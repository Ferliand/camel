import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { FOCUS_SHOTS, shootFocus } from "./ui-screenshots-focus.mjs";

// The UI screenshots workflow shows the Focus page (#363): the task picker,
// then a running session started from it.

test("the focus shots are the picker and a running session, both at /focus", () => {
	assert.deepEqual(
		FOCUS_SHOTS.map((shot) => shot.name),
		["focus-picker", "focus-session"],
	);
	for (const shot of FOCUS_SHOTS) assert.ok(shot.title.startsWith("Focus: "));
});

test("ui-screenshots.mjs shoots Focus last, after the collaboration views", () => {
	const source = readFileSync(
		new URL("./ui-screenshots.mjs", import.meta.url),
		"utf8",
	);
	assert.match(
		source,
		/import \{ shootFocus \} from "\.\/ui-screenshots-focus\.mjs"/,
	);
	const collab = source.indexOf("await shootCollaboration(");
	const focus = source.indexOf("await shootFocus(");
	assert.ok(collab > 0, "shootCollaboration is called");
	assert.ok(focus > collab, "shootFocus runs after shootCollaboration");
});

/** A minimal stand-in for a Playwright page whose /focus picker never shows. */
function fakePage() {
	const calls = [];
	let session = { id: 9, version: 3 };
	const response = (status, body) => ({
		status: () => status,
		json: async () => body,
	});
	const request = {
		get: async (url) => {
			calls.push(["get", url]);
			if (url.endsWith("/api/auth/me"))
				return response(200, { user: { id: 5 } });
			if (url.endsWith("/board"))
				return response(200, { columns: [{ id: 1, isDone: false }] });
			if (url.endsWith("/focus-session")) return response(200, { session });
			return response(404, {});
		},
		post: async (url, { data }) => {
			calls.push(["post", url, data]);
			return response(201, { id: 77 });
		},
		patch: async (url, { data }) => {
			calls.push(["patch", url, data]);
			session = null;
			return response(200, { session: null });
		},
		delete: async (url) => {
			calls.push(["delete", url]);
			return response(204, null);
		},
	};
	const locator = {
		waitFor: async () => {
			throw new Error("picker did not show");
		},
		click: async () => undefined,
		first: () => locator,
	};
	return {
		calls,
		page: {
			request,
			evaluate: async () => "3",
			context: () => ({ cookies: async () => [] }),
			goto: async () => undefined,
			getByRole: () => locator,
			getByText: () => locator,
		},
	};
}

test("shootFocus records a failed picker shot and still cleans up", async () => {
	const { calls, page } = fakePage();
	const errors = [];
	const captured = [];
	await shootFocus({
		page,
		baseUrl: "http://camel.test",
		capture: async (_page, name) => captured.push(name),
		settle: async () => undefined,
		errors,
	});
	assert.deepEqual(captured, []);
	assert.deepEqual(
		errors.map((e) => e.name),
		["focus-picker"],
	);
	const seeded = calls.find(
		([m, url]) => m === "post" && url.endsWith("/cards"),
	);
	assert.deepEqual(
		seeded[2].assigneeIds,
		[5],
		"the seeded card is assigned to the demo user",
	);
	const finishes = calls.filter(([m]) => m === "patch");
	assert.ok(finishes.length >= 1, "a live session is finished");
	assert.equal(finishes[0][2].action, "finish");
	assert.ok(
		calls.some(([m, url]) => m === "delete" && url.endsWith("/cards/77")),
		"the seeded card is deleted",
	);
});
