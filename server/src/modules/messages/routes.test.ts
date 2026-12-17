import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockListThreads, mockGetThread, mockLookupMembership } = vi.hoisted(
	() => ({
		mockListThreads: vi.fn(),
		mockGetThread: vi.fn(),
		mockLookupMembership: vi.fn(),
	}),
);

vi.mock("../../db/kysely.js", () => ({ db: {} }));
vi.mock("../../lib/helpers.js", () => ({
	lookupMembership: mockLookupMembership,
}));
vi.mock("./threads-data.js", () => ({
	listThreads: mockListThreads,
	getThread: mockGetThread,
}));

import { messagesRouter } from "./index.js";

const app = express();
app.use((req, _res, next) => {
	req.user = { id: 7 } as express.Request["user"];
	next();
});
app.use("/api/workspaces/:workspaceId", messagesRouter);

const page = {
	threads: [
		{
			cardId: 3,
			key: "CA-3",
			title: "Notification settings",
			status: "In progress",
			commentCount: 2,
			unread: true,
			mentioned: false,
			lastComment: {
				id: 11,
				excerpt: "Looks great",
				createdAt: "2026-12-16T00:00:00.000Z",
				author: { id: 8, username: "leo", displayName: "Leo" },
			},
		},
	],
	nextCursor: null,
};

beforeEach(() => {
	vi.clearAllMocks();
	mockLookupMembership.mockResolvedValue("member");
	mockListThreads.mockResolvedValue(page);
	mockGetThread.mockResolvedValue(page.threads[0]);
});

describe("GET /workspaces/:workspaceId/messages/threads/:cardId", () => {
	it("returns the thread for a member", async () => {
		const res = await request(app).get("/api/workspaces/5/messages/threads/3");
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ thread: page.threads[0] });
		expect(mockGetThread).toHaveBeenCalledWith(expect.anything(), 5, 7, 3);
	});

	it("returns 404 when the card has no thread", async () => {
		mockGetThread.mockResolvedValue(null);
		const res = await request(app).get("/api/workspaces/5/messages/threads/3");
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: "Not found" });
	});

	it.each([
		"abc",
		"0",
		"2147483648",
	])("returns 400 for card id %s", async (cardId) => {
		const res = await request(app).get(
			`/api/workspaces/5/messages/threads/${cardId}`,
		);
		expect(res.status).toBe(400);
		expect(mockGetThread).not.toHaveBeenCalled();
	});
});

describe("GET /workspaces/:workspaceId/messages/threads", () => {
	it("returns the page for a member with parsed query", async () => {
		const res = await request(app).get(
			"/api/workspaces/5/messages/threads?limit=10&cursor=40",
		);
		expect(res.status).toBe(200);
		expect(res.body).toEqual(page);
		expect(mockLookupMembership).toHaveBeenCalledWith(7, 5);
		expect(mockListThreads).toHaveBeenCalledWith(expect.anything(), 5, 7, {
			limit: 10,
			cursor: 40,
			filter: "all",
		});
	});

	it("answers 404 for a non-member without querying", async () => {
		mockLookupMembership.mockResolvedValue(null);
		const res = await request(app).get("/api/workspaces/5/messages/threads");
		expect(res.status).toBe(404);
		expect(mockListThreads).not.toHaveBeenCalled();
	});

	it.each([
		"filter=bad",
		"limit=0",
		"limit=51",
		"cursor=0",
		"cursor=abc",
	])("answers 400 for %s", async (qs) => {
		const res = await request(app).get(
			`/api/workspaces/5/messages/threads?${qs}`,
		);
		expect(res.status).toBe(400);
		expect(typeof res.body.error).toBe("string");
		expect(mockListThreads).not.toHaveBeenCalled();
	});

	it("answers 400 for a bad workspace id", async () => {
		const res = await request(app).get("/api/workspaces/x/messages/threads");
		expect(res.status).toBe(400);
	});

	it("does not guard sibling paths on the shared mount", async () => {
		const res = await request(app).get("/api/workspaces/5/other");
		expect(res.status).toBe(404);
		expect(mockLookupMembership).not.toHaveBeenCalled();
	});
});
