// End-to-end check of #285: in a new workspace the Board's template picker
// fits inside the Board, and both end cards can be scrolled fully into view.
// Runs in Chromium and in WebKit, since the report came from Safari.
//
// Signs in as the CI teammate (not demo), so the demo account keeps its one
// workspace for the other e2e files that run alongside this one.
// Needs a running Camel (client + server) with that teammate able to sign in,
// as the UI screenshots workflow sets up.
// Usage: BASE_URL=http://127.0.0.1:5173 npm run test:e2e

import assert from "node:assert/strict";
import { after, test } from "node:test";
import { chromium, webkit } from "playwright";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5173";
const USERNAME = process.env.TEAMMATE_USERNAME ?? "sinta";
const PASSWORD = process.env.DEMO_PASSWORD ?? "password";

const ignore = () => undefined;
const cleanups = [];

after(async () => {
	for (const cleanup of cleanups.reverse()) await cleanup().catch(ignore);
});

async function csrfHeaders(context) {
	const cookies = await context.cookies(BASE_URL);
	const token = cookies.find((cookie) => cookie.name === "csrf_token")?.value;
	return token ? { "X-CSRF-Token": decodeURIComponent(token) } : {};
}

// Horizontal geometry of the picker, read in the page. The card row and the
// Board area are found by what scrolls, not by class names.
function measure() {
	const scrollsX = (el) => /auto|scroll/.test(getComputedStyle(el).overflowX);
	const nearestScroller = (el) => {
		let node = el.parentElement;
		while (node && !scrollsX(node)) node = node.parentElement;
		return node;
	};
	const heading = (name) =>
		[...document.querySelectorAll("h3")].find((h) => h.textContent === name);
	const first = heading("Software Dev").closest("article");
	const last = heading("Bug Tracker").closest("article");
	const row = nearestScroller(first);
	const board = nearestScroller(row);
	const button = [...last.querySelectorAll("button")].find(
		(b) => b.textContent.trim() === "Use this template",
	);
	const box = (el) => {
		const r = el.getBoundingClientRect();
		return { left: r.left, right: r.right, top: r.top };
	};

	row.scrollLeft = 0;
	const atStart = { row: box(row), first: box(first) };
	row.scrollLeft = row.scrollWidth;
	const atEnd = {
		scrollLeft: row.scrollLeft,
		row: box(row),
		last: box(last),
		button: box(button),
	};
	return {
		board: {
			...box(board),
			scrollWidth: board.scrollWidth,
			clientWidth: board.clientWidth,
		},
		rowNeedsScroll: row.scrollWidth > row.clientWidth,
		atStart,
		atEnd,
	};
}

for (const [name, browserType] of [
	["Chromium", chromium],
	["WebKit", webkit],
]) {
	test(`${name}: the template picker fits the Board and both end cards come fully into view`, async () => {
		const browser = await browserType.launch();
		cleanups.push(() => browser.close());
		const context = await browser.newContext({
			viewport: { width: 1024, height: 800 },
		});
		const page = await context.newPage();

		await page.goto(`${BASE_URL}/login`);
		await page.getByPlaceholder("Username").fill(USERNAME);
		await page.getByPlaceholder("Password").fill(PASSWORD);
		await page.getByRole("button", { name: "Sign in", exact: true }).click();
		await page.waitForURL((url) => url.pathname.startsWith("/board"), {
			timeout: 30_000,
		});

		const created = await page.request.post(`${BASE_URL}/api/workspaces`, {
			headers: await csrfHeaders(context),
			data: { name: `E2E template picker ${name} ${Date.now()}` },
		});
		assert.equal(created.status(), 201, "creating the workspace should work");
		const { id } = await created.json();
		cleanups.push(async () =>
			page.request.delete(`${BASE_URL}/api/workspaces/${id}`, {
				headers: await csrfHeaders(context),
			}),
		);

		// The app reads the saved workspace when it loads.
		await page.evaluate(
			(workspaceId) =>
				localStorage.setItem("activeWorkspaceId", String(workspaceId)),
			id,
		);
		await page.goto(`${BASE_URL}/board`);
		await page
			.getByRole("heading", { name: "Software Dev", exact: true })
			.waitFor({ timeout: 30_000 });

		const m = await page.evaluate(measure);

		assert.ok(
			m.board.scrollWidth <= m.board.clientWidth,
			`the Board itself should not scroll sideways (${m.board.scrollWidth} > ${m.board.clientWidth})`,
		);
		assert.ok(
			m.atStart.row.left >= m.board.left &&
				m.atStart.row.right <= m.board.right,
			"the template row should sit inside the Board",
		);
		assert.ok(
			m.atStart.first.top >= m.board.top,
			"the cards' top edge should be inside the Board",
		);
		assert.ok(
			m.atStart.first.left >= m.atStart.row.left - 0.5,
			"scrolled to the start, the Software Dev card should be fully in view",
		);
		assert.ok(
			m.rowNeedsScroll,
			"at this width the five cards should need scrolling",
		);
		assert.ok(m.atEnd.scrollLeft > 0, "the template row should scroll");
		assert.ok(
			m.atEnd.last.right <= m.atEnd.row.right + 0.5,
			"scrolled to the end, the Bug Tracker card should be fully in view",
		);
		assert.ok(
			m.atEnd.button.right <= m.atEnd.row.right + 0.5,
			"scrolled to the end, its Use this template button should be in view",
		);
	});
}
