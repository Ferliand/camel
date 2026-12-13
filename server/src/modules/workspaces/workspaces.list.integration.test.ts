// Route + DB integration test for GET /workspaces: each workspace carries its
// timezone (workspace_settings, UTC when unset) so the Board can compute
// workspace-local dates (#283).
//
// Requires a running PostgreSQL instance. Gated behind RUN_INTEGRATION=1.
// Run:
//   RUN_INTEGRATION=1 npx vitest run src/modules/workspaces/workspaces.list.integration.test.ts
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { authUser } = vi.hoisted(() => ({
	authUser: {
		current: null as {
			id: number;
			username: string;
			displayName: string;
			email: string | null;
			emailVerified: boolean;
			needsUsername: boolean;
		} | null,
	},
}));

vi.mock("../../db/redis.js", () => ({
	getRedisClient: vi.fn(),
	connectRedis: vi.fn(),
}));

vi.mock("../../auth.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../../auth.js")>();
	return {
		...actual,
		requireAuth: (req: any, _res: any, next: any) => {
			req.user = authUser.current;
			next();
		},
	};
});

import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { pool } from "../../db/pool.js";
import { createErrorHandler } from "../../middleware/error-handler.js";
import { api } from "../../routes.js";

/** Not used by any other integration test. */
const WORKSPACE_ID = 93;
const USERNAME = `ws-list-tz-${Date.now()}`;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api", api);
app.use(createErrorHandler());

describe.skipIf(!process.env.RUN_INTEGRATION)("GET /api/workspaces", () => {
	let userId: number;

	beforeAll(async () => {
		await pool.query("DELETE FROM workspaces WHERE id = $1", [WORKSPACE_ID]);
		const user = await pool.query(
			`INSERT INTO users (username, display_name, password_hash)
       VALUES ($1, 'List TZ', 'hashed') RETURNING id`,
			[USERNAME],
		);
		userId = user.rows[0].id;
		await pool.query(
			`INSERT INTO workspaces (id, name, owner_user_id, is_personal)
       VALUES ($1, 'List TZ WS', $2, false)`,
			[WORKSPACE_ID, userId],
		);
		await pool.query(
			`INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
			[WORKSPACE_ID, userId],
		);
		authUser.current = {
			id: userId,
			username: USERNAME,
			displayName: "List TZ",
			email: null,
			emailVerified: true,
			needsUsername: false,
		};
	});

	afterAll(async () => {
		await pool.query("DELETE FROM workspaces WHERE id = $1", [WORKSPACE_ID]);
		await pool.query("DELETE FROM users WHERE id = $1", [userId]);
		await pool.end();
	});

	const listedTimezone = async () => {
		const res = await request(app).get("/api/workspaces");
		expect(res.status).toBe(200);
		return res.body.workspaces.find(
			(ws: { id: number }) => ws.id === WORKSPACE_ID,
		)?.timezone;
	};

	it("reports UTC for a workspace without settings", async () => {
		expect(await listedTimezone()).toBe("UTC");
	});

	it("reports the workspace's configured timezone", async () => {
		await pool.query(
			"INSERT INTO workspace_settings (workspace_id, timezone) VALUES ($1, 'Asia/Jakarta')",
			[WORKSPACE_ID],
		);
		expect(await listedTimezone()).toBe("Asia/Jakarta");
	});
});
