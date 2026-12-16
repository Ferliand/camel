// End-to-end check of #283: the Kanban Board's card filters. Picking a label
// hides the other cards, Due this week keeps cards due from today through
// Sunday, the active filters show as removable badges, and when nothing
// matches the Board says so until Clear all brings every card back.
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

const STAMP = Date.now();
const LABEL_NAME = `E2E filter ${STAMP}`;
const LABELED_TITLE = `E2E labeled card ${STAMP}`;
const DUE_TITLE = `E2E due today card ${STAMP}`;

let browser;
let context;
let page;
let workspaceId;
const cardIds = [];

async function csrfHeaders() {
	const cookies = await context.cookies(BASE_URL);
	const token = cookies.find((cookie) => cookie.name === "csrf_token")?.value;
	return token ? { "X-CSRF-Token": decodeURIComponent(token) } : {};
}

const wsApi = (path) => `${BASE_URL}/api/workspaces/${workspaceId}${path}`;

/** The active workspace and its timezone (UTC when none is set). */
async function pickWorkspace() {
	const saved = await page.evaluate(() =>
		localStorage.getItem("activeWorkspaceId"),
	);
	const res = await page.request.get(`${BASE_URL}/api/workspaces`);
	assert.equal(res.status(), 200);
	const { workspaces } = await res.json();
	const workspace =
		workspaces.find((ws) => String(ws.id) === saved) ?? workspaces[0];
	return { id: workspace.id, timezone: workspace.timezone ?? "UTC" };
}

/** Today's date (YYYY-MM-DD) in the workspace's timezone. */
function todayIn(timezone) {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: timezone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(new Date());
}

async function createCard(data) {
	const res = await page.request.post(wsApi("/cards"), {
		headers: await csrfHeaders(),
		data,
	});
	assert.equal(res.status(), 201, `creating "${data.title}" should succeed`);
	cardIds.push((await res.json()).id);
}

const filterTrigger = () => page.getByRole("button", { name: /^Filters/ });
// The filters sit behind the toolbar's Filters trigger; open it when closed.
async function filters() {
	if ((await filterTrigger().getAttribute("aria-expanded")) !== "true")
		await filterTrigger().click();
	return page.getByRole("group", { name: "Filter cards" });
}
const labelChip = async () =>
	(await filters())
		.getByRole("group", { name: "Label", exact: true })
		.getByRole("button", { name: LABEL_NAME, exact: true });
const activeFilters = () => page.getByRole("group", { name: "Active filters" });
const labelBadge = () =>
	activeFilters().getByRole("button", {
		name: `Remove filter Label: ${LABEL_NAME}`,
	});
const cardTitle = (title) => page.getByText(title, { exact: true });
const shown = (title) => cardTitle(title).waitFor({ timeout: 15_000 });
const hidden = (title) =>
	cardTitle(title).waitFor({ state: "detached", timeout: 15_000 });

before(async () => {
	browser = await chromium.launch();
	context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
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
	const workspace = await pickWorkspace();
	workspaceId = workspace.id;

	const board = await page.request.get(wsApi("/board"));
	assert.equal(board.status(), 200);
	const columnId = (await board.json()).columns.find((c) => !c.isDone)?.id;
	assert.ok(Number.isInteger(columnId), "the board should have an open column");

	const label = await page.request.post(wsApi("/tracker/vocabularies"), {
		headers: await csrfHeaders(),
		data: { kind: "label", name: LABEL_NAME, position: 9999 },
	});
	assert.equal(label.status(), 201, "creating the test label should succeed");
	const labelId = (await label.json()).id;

	await createCard({ columnId, title: LABELED_TITLE, labelIds: [labelId] });
	await createCard({
		columnId,
		title: DUE_TITLE,
		dueDate: todayIn(workspace.timezone),
	});

	await page.goto(`${BASE_URL}/board`);
	await shown(LABELED_TITLE);
	await shown(DUE_TITLE);
});

after(async () => {
	for (const id of cardIds) {
		await page.request
			.delete(wsApi(`/cards/${id}`), { headers: await csrfHeaders() })
			.catch(() => undefined);
	}
	await browser?.close();
});

test("a label filter shows only that label's cards and a removable badge", async () => {
	await (await labelChip()).click();
	await hidden(DUE_TITLE);
	await shown(LABELED_TITLE);
	await labelBadge().waitFor();
});

test("Due this week, then no matches, then Clear all restores the board", async () => {
	await labelBadge().waitFor();
	await labelBadge().click();
	await labelBadge().waitFor({ state: "detached" });
	await shown(DUE_TITLE);

	await (await filters())
		.getByRole("button", { name: "Due this week" })
		.click();
	await hidden(LABELED_TITLE);
	await shown(DUE_TITLE);

	await (await labelChip()).click();
	await page
		.getByText("No cards match these filters.")
		.waitFor({ timeout: 15_000 });
	await hidden(DUE_TITLE);
	await hidden(LABELED_TITLE);
	assert.ok(
		(await page.getByText("No matching cards").count()) > 0,
		"columns with cards should say no cards match",
	);

	// The open Filters panel is a popover and covers Clear all; dismiss it first.
	await page.keyboard.press("Escape");
	await page
		.getByRole("group", { name: "Filter cards" })
		.waitFor({ state: "detached" });
	// Escape focused the trigger; move focus away so the assertion below
	// proves that Clear all itself returns focus to it.
	const clearAll = activeFilters().getByRole("button", { name: "Clear all" });
	await clearAll.focus();
	await clearAll.click();
	await shown(LABELED_TITLE);
	await shown(DUE_TITLE);
	assert.equal(
		await page.getByText("No cards match these filters.").count(),
		0,
	);
	assert.equal(
		await page.evaluate(() =>
			document.activeElement?.getAttribute("aria-label"),
		),
		"Filters",
		"focus should land on the Filters trigger",
	);
});
