// Run from the repo root after building the client. Pass a build directory or
// a local Vite URL as the first argument. All workspace traffic stays in memory.
import assert from "node:assert/strict";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";

const target = process.argv[2] ?? "client/dist";
const dev = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(target);
const baseURL = dev ? target : "http://camel.test";
const browser = await chromium.launch();
const page = await browser.newPage({
	baseURL,
	viewport: { width: 1440, height: 900 },
});
page.setDefaultTimeout(10000);
const issues = [];
page.on("pageerror", (error) => issues.push(error.message));
page.on("console", (msg) => {
	if (["warning", "error"].includes(msg.type())) issues.push(msg.text());
});
const user = {
	id: 1,
	username: "tester",
	displayName: "Tester",
	emailVerified: true,
};
const workspace = {
	id: 7,
	name: "Workspace",
	role: "owner",
	isPersonal: false,
	memberCount: 1,
};
const status = {
	id: 1,
	kind: "status",
	name: "Backlog",
	position: 1,
	colour: "#888888",
	slot: "backlog",
	category: "unstarted",
};
const now = new Date().toISOString();
const card = {
	id: 12,
	key: "QA-12",
	title: "Review release",
	description: "",
	columnId: 1,
	version: 1,
	position: 1024,
	createdAt: now,
	updatedAt: now,
	startedAt: null,
	doneAt: null,
	dueDate: null,
	labels: [],
	assignees: [],
	attachments: [],
};
const metrics = {
	throughput: 5,
	wipCount: 3,
	avgLeadTimeMs: 86400000,
	avgCycleTimeMs: 43200000,
};
const weeks = [2, 1, 0].map((n) => ({
	...metrics,
	weekStart: new Date(Date.now() - n * 604800000).toISOString(),
	throughput: 5 + n,
}));
const move = Promise.withResolvers();
const acknowledge = Promise.withResolvers();
let moves = 0;
let reads = 0;

async function api(route, url) {
	const request = route.request();
	const path = url.pathname.slice(4).replace(/^\/workspaces\/7\//, "/");
	if (path === "/cards/12/move" && request.method() === "POST") {
		moves++;
		move.resolve(request.postDataJSON());
		await acknowledge.promise;
		card.columnId = 2;
		card.version++;
		return route.fulfill({ json: card });
	}
	if (request.method() !== "GET" && path !== "/presence/heartbeat") {
		issues.push("Unexpected mutation: " + path);
		return route.abort();
	}
	if (path === "/board") reads++;
	const columns = ["Queue", "Working"].map((title, index) => ({
		id: index + 1,
		title,
		position: (index + 1) * 1024,
		wipLimit: null,
		policy: "",
		isDone: false,
		isSignable: false,
		color: null,
		cards: card.columnId === index + 1 ? [card] : [],
	}));
	const fixtures = {
		"/auth/me": { user },
		"/workspaces": { workspaces: [workspace], pendingInvites: [] },
		"/board": { columns },
		"/settings": { settings: {} },
		"/activity": { events: [] },
		"/presence": { users: [] },
		"/workload": { members: [], unassigned: 0 },
		"/metrics": metrics,
		"/metrics/history": { weeks },
		"/tracker/vocabularies":
			url.searchParams.get("kind") === "status" ? [status] : [],
		"/tracker/projects": [],
		"/stars": [],
		"/work-items": [
			{
				...card,
				id: 13,
				key: "QA-13",
				title: "Tracker review",
				source: "tracker",
				status,
				priority: null,
			},
		],
		"/chat/threads": [{ id: 42, title: "Conversation" }],
		"/chat/threads/42": [],
	};
	return route.fulfill({
		json: fixtures[path] ?? {
			items: [],
			members: [],
			enabled: false,
			notifications: [],
			unreadCount: 0,
			users: [],
		},
	});
}

await page.route("**/*", (route) => {
	const url = new URL(route.request().url());
	if (url.origin !== baseURL) {
		return route.fulfill({ status: 204 });
	}
	if (url.pathname.startsWith("/api/")) return api(route, url);
	if (dev) return route.continue();
	const root = resolve(target);
	const file = resolve(
		root,
		route.request().isNavigationRequest()
			? "index.html"
			: decodeURIComponent(url.pathname.slice(1)),
	);
	return file.startsWith(root + sep)
		? route.fulfill({ path: file })
		: route.abort();
});
await page.addInitScript(() => {
	const streams = new Set();
	window.EventSource = class extends EventTarget {
		constructor(url) {
			super();
			this.url = url;
			streams.add(this);
		}
		close() {
			streams.delete(this);
		}
	};
	window.notifyBoard = () => {
		const active = [...streams].filter(
			(s) => s.url.endsWith("/events/stream") && s.url.includes("/workspaces/"),
		);
		for (const s of active)
			s.onmessage?.({
				data: JSON.stringify({ type: "card.updated", cardId: 12 }),
			});
		return active.length;
	};
	const nativeFetch = window.fetch;
	window.sent = [];
	window.fetch = async (input, options) => {
		if (!String(input).endsWith("/chat/threads/42/messages"))
			return nativeFetch(input, options);
		window.sent.push(JSON.parse(options.body).message);
		return new Response(
			new ReadableStream({
				start(controller) {
					const send = (event) =>
						controller.enqueue(
							new TextEncoder().encode(JSON.stringify(event) + "\n"),
						);
					send({ type: "token", text: "Partial" });
					window.finishTurn = () => {
						send({ type: "token", text: " response" });
						send({ type: "done", messageId: 82 });
						controller.close();
					};
				},
			}),
			{ headers: { "Content-Type": "application/x-ndjson" } },
		);
	};
});
const text = (value) => page.getByText(value, { exact: true }).first();
const go = async (path) => {
	await page
		.locator('a[href="' + path + '"]')
		.first()
		.click();
	await page.waitForURL("**" + path + "*");
};
try {
	await page.goto("/board");
	const start = text("Review release");
	await start.waitFor();
	const from = await start.boundingBox(),
		to = await text("Nothing here yet.").boundingBox();
	await page.mouse.move(from.x + 8, from.y + 8);
	await page.mouse.down();
	await page.mouse.move(to.x + 80, to.y + 26, { steps: 25 });
	await page.mouse.up();
	const dest = page.getByRole("region", { name: "Working" });
	await dest.getByText(card.title).waitFor();
	assert.equal(
		(
			await Promise.race([
				move.promise,
				page.waitForTimeout(3000).then(() => null),
			])
		)?.toColumnId,
		2,
	);
	const response = page.waitForResponse((r) =>
		r.url().endsWith("/cards/12/move"),
	);
	acknowledge.resolve();
	await (await response).finished();
	assert.equal(moves, 1);
	console.log("Optimistic drag passed");
	await go("/tracker");
	await text("Tracker review").waitFor();
	await go("/board");
	await dest.getByText(card.title).waitFor();
	const before = reads;
	card.title = "Updated remotely";
	assert.equal(await page.evaluate(() => window.notifyBoard()), 1);
	await text(card.title).waitFor();
	assert.ok(reads > before);
	console.log("Tracker, navigation and realtime refresh passed");
	await go("/dashboard");
	const chart = page
		.locator("section")
		.filter({ has: page.getByRole("heading", { name: "Throughput per week" }) })
		.locator(".recharts-surface")
		.first();
	await chart.waitFor();
	const width = (await chart.boundingBox()).width;
	assert.ok(width > 0);
	await page.setViewportSize({ width: 1100, height: 840 });
	await page.waitForFunction(
		([svg, w]) =>
			svg.getBoundingClientRect().width > 0 &&
			svg.getBoundingClientRect().width !== w,
		[await chart.elementHandle(), width],
	);
	console.log("Recharts render and resize passed");
	await page.goto("/chat/42");
	const input = page.getByPlaceholder("Message Camel…");
	await input.pressSequentially("Show my tasks");
	assert.equal(await input.inputValue(), "Show my tasks");
	await page.getByRole("button", { name: "Send", exact: true }).click();
	await text("Partial").waitFor();
	await page.evaluate(() => window.finishTurn());
	await text("Partial response").waitFor();
	assert.deepEqual(await page.evaluate(() => window.sent), ["Show my tasks"]);
	assert.equal(await input.inputValue(), "");
	await page.goto("/board");
	await text(card.title).waitFor();
	console.log("Assistant UI single send, partial and final response passed");
	// React 18 logs one initial measurement per chart, twice in StrictMode.
	const isMeasurement = (message) =>
		message.startsWith(
			"The width(-1) and height(-1) of chart should be greater than 0",
		);
	const measurements = issues.filter(isMeasurement).length;
	console.log("Chart measurement warnings", measurements);
	assert.ok(measurements <= (dev ? 16 : 8));
	assert.deepEqual(
		issues.filter((message) => !isMeasurement(message)),
		[],
	);
} catch (error) {
	console.error(
		issues.slice(0, 4),
		(await page.locator("body").innerText()).slice(0, 420),
	);
	throw error;
} finally {
	acknowledge.resolve();
	await browser.close();
}
