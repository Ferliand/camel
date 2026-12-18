// End-to-end check of #370: marking a card's comment notifications as read
// answers 404, like the thread endpoint, when the card is not a live board card
// in the workspace (missing, or deleted while its conversation was open).
//
// API only, with one sign-in: the CI e2e run is close to the auth rate limit.
// Needs a running Camel (client + server) with the seeded demo account able to
// sign in, as the UI screenshots workflow sets up.
// Usage: BASE_URL=http://127.0.0.1:5173 npm run test:e2e

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { request } from "playwright";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5173";
const USERNAME = process.env.DEMO_USERNAME ?? "demo";
const PASSWORD = process.env.DEMO_PASSWORD ?? "password";
const MISSING_CARD_ID = 2147483647;

let api;
let workspaceId;
let cardId;

const wsApi = (path) => `${BASE_URL}/api/workspaces/${workspaceId}${path}`;

async function csrfHeaders() {
	const { cookies } = await api.storageState();
	const token = cookies.find((cookie) => cookie.name === "csrf_token")?.value;
	return token ? { "X-CSRF-Token": decodeURIComponent(token) } : {};
}

const markRead = async (id) =>
	api.post(wsApi(`/notifications/cards/${id}/read`), {
		headers: await csrfHeaders(),
	});

before(async () => {
	api = await request.newContext({ baseURL: BASE_URL });
	const login = await api.post(`${BASE_URL}/api/auth/login`, {
		data: { username: USERNAME, password: PASSWORD },
	});
	assert.equal(login.status(), 200, "the demo user should sign in");

	const workspaces = await api.get(`${BASE_URL}/api/workspaces`);
	assert.equal(workspaces.status(), 200);
	workspaceId = (await workspaces.json()).workspaces[0]?.id;
	assert.ok(Number.isInteger(workspaceId), "the demo user needs a workspace");

	const board = await api.get(wsApi("/board"));
	assert.equal(board.status(), 200);
	const columnId = (await board.json()).columns.find((c) => !c.isDone)?.id;
	assert.ok(Number.isInteger(columnId), "the board should have an open column");

	const card = await api.post(wsApi("/cards"), {
		headers: await csrfHeaders(),
		data: { title: `E2E card read ${Date.now()}`, columnId },
	});
	assert.equal(card.status(), 201, await card.text());
	cardId = (await card.json()).id;
	assert.ok(Number.isInteger(cardId));
});

after(async () => {
	if (api && cardId) {
		await api
			.delete(wsApi(`/cards/${cardId}`), { headers: await csrfHeaders() })
			.catch(() => undefined);
	}
	await api?.dispose();
});

test("a live card in the workspace is marked read", async () => {
	const res = await markRead(cardId);
	assert.equal(res.status(), 200);
	const body = await res.json();
	assert.equal(body.ok, true);
	assert.deepEqual(body.markedIds, []);
	assert.ok(Number.isInteger(body.unreadCount));
});

test("a card id that does not exist gets the thread endpoint's 404", async () => {
	const res = await markRead(MISSING_CARD_ID);
	assert.equal(res.status(), 404);
	assert.deepEqual(await res.json(), { error: "Not found" });
	const thread = await api.get(wsApi(`/messages/threads/${MISSING_CARD_ID}`));
	assert.equal(thread.status(), 404);
});

test("a card deleted while its conversation is open gets the same 404", async () => {
	const deleted = await api.delete(wsApi(`/cards/${cardId}`), {
		headers: await csrfHeaders(),
	});
	assert.ok(deleted.ok(), `delete failed with ${deleted.status()}`);
	const res = await markRead(cardId);
	assert.equal(res.status(), 404);
	assert.deepEqual(await res.json(), { error: "Not found" });
});
