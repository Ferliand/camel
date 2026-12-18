import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	lookupMembership: vi.fn(),
	requireBoardCard: vi.fn(),
	markCardCommentNotificationsRead: vi.fn(),
	countUnreadNotifications: vi.fn(),
	pushReadEvent: vi.fn(),
	pushNotificationToUser: vi.fn(),
	pushReadAllEvent: vi.fn(),
	sseNotificationHandler: vi.fn(),
}));

vi.mock("../../db/kysely.js", () => ({ db: {} }));
vi.mock("../../lib/helpers.js", () => ({
	lookupMembership: mocks.lookupMembership,
}));
vi.mock("../board/index.js", () => ({
	requireBoardCard: mocks.requireBoardCard,
}));
vi.mock("./card-read-data.js", () => ({
	countUnreadNotifications: mocks.countUnreadNotifications,
	markCardCommentNotificationsRead: mocks.markCardCommentNotificationsRead,
}));
vi.mock("./sse.js", () => ({
	pushNotificationToUser: mocks.pushNotificationToUser,
	pushReadAllEvent: mocks.pushReadAllEvent,
	pushReadEvent: mocks.pushReadEvent,
	sseNotificationHandler: mocks.sseNotificationHandler,
}));

import { notificationsRouter } from "./router.js";

function createApp() {
	const app = express();
	app.use((req, _res, next) => {
		req.user = { id: 7 } as express.Request["user"];
		next();
	});
	app.use("/api/workspaces/:workspaceId/notifications", notificationsRouter);
	return app;
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.lookupMembership.mockResolvedValue("member");
	mocks.requireBoardCard.mockResolvedValue({ id: 9, column_id: 3 });
	mocks.markCardCommentNotificationsRead.mockResolvedValue([11, 12]);
	mocks.countUnreadNotifications.mockResolvedValue(4);
});

describe("POST /notifications/cards/:cardId/read", () => {
	it("marks unread card comment notifications and emits each read event", async () => {
		const res = await request(createApp()).post(
			"/api/workspaces/5/notifications/cards/9/read",
		);
		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			ok: true,
			markedCount: 2,
			markedIds: [11, 12],
			unreadCount: 4,
		});
		expect(mocks.markCardCommentNotificationsRead).toHaveBeenCalledWith(
			expect.anything(),
			5,
			7,
			9,
		);
		expect(mocks.pushReadEvent).toHaveBeenNthCalledWith(1, 7, 5, 11);
		expect(mocks.pushReadEvent).toHaveBeenNthCalledWith(2, 7, 5, 12);
	});

	it("returns zero without emitting when there are no unread notifications", async () => {
		mocks.markCardCommentNotificationsRead.mockResolvedValue([]);
		const res = await request(createApp()).post(
			"/api/workspaces/5/notifications/cards/9/read",
		);
		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			ok: true,
			markedCount: 0,
			markedIds: [],
			unreadCount: 4,
		});
		expect(mocks.pushReadEvent).not.toHaveBeenCalled();
	});

	it.each(["abc", "0", "2147483648"])("rejects card id %s", async (cardId) => {
		const res = await request(createApp()).post(
			`/api/workspaces/5/notifications/cards/${cardId}/read`,
		);
		expect(res.status).toBe(400);
		expect(mocks.markCardCommentNotificationsRead).not.toHaveBeenCalled();
	});

	it("returns 404 for a non-member without updating notifications", async () => {
		mocks.lookupMembership.mockResolvedValue(null);
		const res = await request(createApp()).post(
			"/api/workspaces/5/notifications/cards/9/read",
		);
		expect(res.status).toBe(404);
		expect(mocks.markCardCommentNotificationsRead).not.toHaveBeenCalled();
	});

	it("returns the thread endpoint's 404 when the card is not a live board card in this workspace", async () => {
		mocks.requireBoardCard.mockResolvedValue(null);
		const res = await request(createApp()).post(
			"/api/workspaces/5/notifications/cards/9/read",
		);
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: "Not found" });
		expect(mocks.requireBoardCard).toHaveBeenCalledWith(
			expect.anything(),
			5,
			9,
		);
		expect(mocks.markCardCommentNotificationsRead).not.toHaveBeenCalled();
		expect(mocks.countUnreadNotifications).not.toHaveBeenCalled();
		expect(mocks.pushReadEvent).not.toHaveBeenCalled();
	});
});
