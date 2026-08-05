import "dotenv/config";
import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";

const { mockPublishEvent, mockTestUser } = vi.hoisted(() => ({
	mockPublishEvent: vi.fn(),
	mockTestUser: { id: 1, username: "testuser", displayName: "Test User" },
}));

vi.mock("../db/redis.js", () => ({
	getRedisClient: vi.fn(),
	connectRedis: vi.fn(),
}));

vi.mock("../realtime.js", () => ({
	publishEvent: mockPublishEvent,
	clearPresence: vi.fn(),
	heartbeat: vi.fn(),
	onlineUsers: vi.fn().mockResolvedValue([]),
	sseHandler: vi.fn(),
	createRealtimeHub: vi.fn(),
	initRealtime: vi.fn(),
	workspaceEventChannel: vi.fn(),
	workspacePresenceKey: vi.fn(),
	workspacePresencePattern: vi.fn(),
}));

vi.mock("../auth.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../auth.js")>();
	return {
		...actual,
		requireAuth: (req: any, _res: any, next: any) => {
			req.user = mockTestUser;
			next();
		},
	};
});

import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { pool } from "../db/pool.js";
import { createErrorHandler } from "../middleware/error-handler.js";
import { api } from "../routes.js";

const WORKSPACE_ID = 98;

function createTestApp() {
	const app = express();
	app.use(express.json());
	app.use(cookieParser());
	app.use("/api", api);
	app.use(createErrorHandler());
	return app;
}

const app = createTestApp();

async function cleanup() {
	await pool.query("DELETE FROM card_comments WHERE workspace_id = $1", [
		WORKSPACE_ID,
	]);
	await pool.query("DELETE FROM cards WHERE workspace_id = $1", [WORKSPACE_ID]);
	await pool.query("DELETE FROM columns WHERE workspace_id = $1", [
		WORKSPACE_ID,
	]);
	await pool.query("DELETE FROM workspaces WHERE id = $1", [WORKSPACE_ID]);
}

async function setupFixtures() {
	await pool.query(
		`INSERT INTO users (id, username, display_name, password_hash)
     VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
		[
			mockTestUser.id,
			mockTestUser.username,
			mockTestUser.displayName,
			"hashed",
		],
	);
	await pool.query(
		`INSERT INTO workspaces (id, name, owner_user_id, is_personal)
     VALUES ($1, $2, $3, false) ON CONFLICT (id) DO NOTHING`,
		[WORKSPACE_ID, "Comment Test Workspace", mockTestUser.id],
	);
	await pool.query(
		`INSERT INTO workspace_members (workspace_id, user_id, role)
     VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`,
		[WORKSPACE_ID, mockTestUser.id],
	);
	await pool.query(
		`INSERT INTO columns (id, title, position, workspace_id)
     VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
		[1, "To Do", 1.0, WORKSPACE_ID],
	);
	await pool.query(
		`INSERT INTO cards (id, column_id, title, workspace_id)
     VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
		[1, 1, "Test Card", WORKSPACE_ID],
	);
}

beforeEach(async () => {
	await setupFixtures();
	mockPublishEvent.mockClear();
});

afterEach(async () => {
	await cleanup();
});

afterAll(async () => {
	await pool.end();
});

describe("Card Comments API", () => {
	describe("GET /workspaces/:workspaceId/cards/:cardId/comments", () => {
		it("returns empty array when no comments exist", async () => {
			const res = await request(app)
				.get(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments`)
				.expect(200);

			expect(res.body).toEqual([]);
		});

		it("returns comments with author info", async () => {
			// Create a comment first
			await pool.query(
				`INSERT INTO card_comments (card_id, workspace_id, author_id, content)
         VALUES ($1, $2, $3, $4)`,
				[1, WORKSPACE_ID, mockTestUser.id, "Test comment"],
			);

			const res = await request(app)
				.get(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments`)
				.expect(200);

			expect(res.body).toHaveLength(1);
			expect(res.body[0]).toMatchObject({
				authorId: mockTestUser.id,
				authorName: mockTestUser.displayName,
				content: "Test comment",
				createdAt: expect.any(String),
				updatedAt: expect.any(String),
			});
		});

		it("returns 404 for non-existent card", async () => {
			const res = await request(app)
				.get(`/api/workspaces/${WORKSPACE_ID}/cards/999/comments`)
				.expect(404);

			expect(res.body.error).toBe("card not found");
		});
	});

	describe("POST /workspaces/:workspaceId/cards/:cardId/comments", () => {
		it("creates a comment and increments card version", async () => {
			const res = await request(app)
				.post(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments`)
				.send({ content: "New comment" })
				.expect(201);

			expect(res.body).toMatchObject({
				authorId: mockTestUser.id,
				authorName: mockTestUser.displayName,
				content: "New comment",
			});

			// Verify card version was incremented
			const card = await pool.query("SELECT version FROM cards WHERE id = 1");
			expect(card.rows[0].version).toBe(2);
		});

		it("returns 400 when content is empty", async () => {
			const res = await request(app)
				.post(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments`)
				.send({ content: "" })
				.expect(400);

			expect(res.body.error).toBe("content is required");
		});

		it("returns 404 for non-existent card", async () => {
			const res = await request(app)
				.post(`/api/workspaces/${WORKSPACE_ID}/cards/999/comments`)
				.send({ content: "Test" })
				.expect(404);

			expect(res.body.error).toBe("card not found");
		});
	});

	describe("PATCH /workspaces/:workspaceId/cards/:cardId/comments/:commentId", () => {
		it("updates comment content", async () => {
			// Create a comment
			const insertRes = await pool.query(
				`INSERT INTO card_comments (card_id, workspace_id, author_id, content)
         VALUES ($1, $2, $3, $4) RETURNING id`,
				[1, WORKSPACE_ID, mockTestUser.id, "Original content"],
			);
			const commentId = insertRes.rows[0].id;

			const res = await request(app)
				.patch(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments/${commentId}`)
				.send({ content: "Updated content" })
				.expect(200);

			expect(res.body.content).toBe("Updated content");
		});

		it("returns 403 when user is not comment author", async () => {
			// Create comment as different user
			const insertRes = await pool.query(
				`INSERT INTO card_comments (card_id, workspace_id, author_id, content)
         VALUES ($1, $2, $3, $4) RETURNING id`,
				[1, WORKSPACE_ID, 999, "Other user's comment"],
			);
			const commentId = insertRes.rows[0].id;

			const res = await request(app)
				.patch(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments/${commentId}`)
				.send({ content: "Attempted update" })
				.expect(403);

			expect(res.body.error).toBe("only the author can edit this comment");
		});

		it("returns 409 on version conflict", async () => {
			// Create comment
			const insertRes = await pool.query(
				`INSERT INTO card_comments (card_id, workspace_id, author_id, content, version)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
				[1, WORKSPACE_ID, mockTestUser.id, "Original", 1],
			);
			const commentId = insertRes.rows[0].id;

			// Simulate concurrent update
			await pool.query("UPDATE card_comments SET version = 2 WHERE id = $1", [
				commentId,
			]);

			const res = await request(app)
				.patch(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments/${commentId}`)
				.send({ content: "Conflict update", version: 1 })
				.expect(409);

			expect(res.body.error).toBe("Someone else updated this comment first.");
		});
	});

	describe("DELETE /workspaces/:workspaceId/cards/:cardId/comments/:commentId", () => {
		it("deletes a comment", async () => {
			// Create a comment
			const insertRes = await pool.query(
				`INSERT INTO card_comments (card_id, workspace_id, author_id, content)
         VALUES ($1, $2, $3, $4) RETURNING id`,
				[1, WORKSPACE_ID, mockTestUser.id, "To be deleted"],
			);
			const commentId = insertRes.rows[0].id;

			await request(app)
				.delete(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments/${commentId}`)
				.expect(204);

			// Verify comment is deleted
			const check = await pool.query(
				"SELECT id FROM card_comments WHERE id = $1",
				[commentId],
			);
			expect(check.rows).toHaveLength(0);
		});

		it("returns 404 for non-existent comment", async () => {
			const res = await request(app)
				.delete(`/api/workspaces/${WORKSPACE_ID}/cards/1/comments/999`)
				.expect(404);

			expect(res.body.error).toBe("comment not found");
		});
	});
});
