// End-to-end check of #286: an editable chip on a Board card toggles its own
// popover. A click opens it, a second click on the same chip closes it, and
// Enter and Space on the focused chip do the same. Opening and closing with
// no edit sends no write for the card.
//
// Needs a running Camel (client + server) with the seeded demo account able to
// sign in, as the UI screenshots workflow sets up.
// Usage: BASE_URL=http://127.0.0.1:5173 npm run test:e2e

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5173";
const USERNAME = process.env.DEMO_USERNAME ?? "demo";
const PASSWORD = process.env.DEMO_PASSWORD ?? "password";

const CARD_TITLE = `E2E chip toggle ${Date.now()}`;

let browser;
let context;
let page;
let workspaceId;
let cardId;
let recording = false;
const cardWrites = [];

async function csrfHeaders() {
	const cookies = await context.cookies(BASE_URL);
	const token = cookies.find((cookie) => cookie.name === "csrf_token")?.value;
	return token ? { "X-CSRF-Token": decodeURIComponent(token) } : {};
}

const wsApi = (path) => `${BASE_URL}/api/workspaces/${workspaceId}${path}`;

async function pickWorkspace() {
	const saved = await page.evaluate(() =>
		localStorage.getItem("activeWorkspaceId"),
	);
	if (saved && /^\d+$/.test(saved)) return Number(saved);
	const res = await page.request.get(`${BASE_URL}/api/workspaces`);
	assert.equal(res.status(), 200);
	const { workspaces } = await res.json();
	assert.equal(workspaces.length, 1, "the demo user should have one workspace");
	return workspaces[0].id;
}

// The test card on the board: the nearest sortable item around its title.
const testCard = () =>
	page
		.getByText(CARD_TITLE, { exact: true })
		.locator('xpath=ancestor::*[@aria-roledescription="sortable"][1]');

before(async () => {
	browser = await chromium.launch();
	context = await browser.newContext({
		viewport: { width: 1280, height: 800 },
	});
	page = await context.newPage();
	await page.goto(`${BASE_URL}/login`);
	await page.getByPlaceholder("Username").fill(USERNAME);
	await page.getByPlaceholder("Password").fill(PASSWORD);
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
	await page.waitForURL((url) => url.pathname.startsWith("/board"), {
		timeout: 30_000,
	});
	await page.getByRole("navigation", { name: "Main" }).first().waitFor();
	workspaceId = await pickWorkspace();

	const board = await page.request.get(wsApi("/board"));
	assert.equal(board.status(), 200);
	const columnId = (await board.json()).columns.find((c) => !c.isDone)?.id;
	assert.ok(Number.isInteger(columnId), "the board should have an open column");

	const card = await page.request.post(wsApi("/cards"), {
		headers: await csrfHeaders(),
		data: { columnId, title: CARD_TITLE },
	});
	assert.equal(card.status(), 201, "creating the test card should succeed");
	cardId = (await card.json()).id;

	page.on("request", (request) => {
		if (!recording || request.method() === "GET") return;
		if (new URL(request.url()).pathname.includes(`/cards/${cardId}`)) {
			cardWrites.push(`${request.method()} ${request.url()}`);
		}
	});

	await page.goto(`${BASE_URL}/board`);
	await testCard().waitFor({ timeout: 30_000 });
	recording = true;
});

after(async () => {
	recording = false;
	if (cardId) {
		await page.request
			.delete(wsApi(`/cards/${cardId}`), { headers: await csrfHeaders() })
			.catch(() => undefined);
	}
	await browser?.close();
});

async function expectOpen(chip, dialogName, open) {
	const dialog = page.getByRole("dialog", { name: dialogName });
	if (open) await dialog.waitFor({ state: "visible" });
	else await dialog.waitFor({ state: "detached" });
	assert.equal(await chip.getAttribute("aria-expanded"), String(open));
}

test("a second click on the Priority chip closes its popover, and a third reopens it", async () => {
	const chip = testCard().getByRole("button", { name: /^Priority:/ });
	await chip.click();
	await expectOpen(chip, "Priority", true);
	await chip.click();
	await expectOpen(chip, "Priority", false);
	await chip.click();
	await expectOpen(chip, "Priority", true);
	await chip.click();
	await expectOpen(chip, "Priority", false);
});

test("Enter and Space on the focused Priority chip toggle its popover", async () => {
	const chip = testCard().getByRole("button", { name: /^Priority:/ });
	await chip.focus();
	await page.keyboard.press("Enter");
	await expectOpen(chip, "Priority", true);
	// Opening moves focus into the picker's search; bring it back to the chip.
	await chip.focus();
	await page.keyboard.press(" ");
	await expectOpen(chip, "Priority", false);
});

test("the Due date chip toggles with clicks and keeps the date unchanged", async () => {
	const chip = testCard().getByRole("button", { name: /^Due date:/ });
	await chip.click();
	await expectOpen(chip, "Due date", true);
	await chip.click();
	await expectOpen(chip, "Due date", false);
	assert.equal(await chip.getAttribute("aria-label"), "Due date: not set");
});

test("opening and closing without an edit sends no write for the card", async () => {
	await page.waitForTimeout(1_000);
	assert.deepEqual(cardWrites, []);
});
