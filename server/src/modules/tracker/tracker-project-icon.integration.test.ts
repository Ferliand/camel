// server/src/modules/tracker/tracker-project-icon.integration.test.ts
// Requires PostgreSQL. Gated: RUN_INTEGRATION=1
// Run: RUN_INTEGRATION=1 make test-focused WORKSPACE=server FILE=src/modules/tracker/tracker-project-icon.integration.test.ts
// Optional project icon round-trips through POST, PATCH and GET /tracker/projects (#280).
import "dotenv/config";
import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockCurrentUser } = vi.hoisted(() => ({
	mockCurrentUser: {
		id: 7281,
		username: "icon-user",
		displayName: "Icon User",
	},
}));

vi.mock("../../db/redis.js", () => ({
	getRedisClient: vi.fn(),
	connectRedis: vi.fn(),
}));

vi.mock("../../realtime.js", () => ({
	publishEvent: vi.fn().mockResolvedValue(undefined),
	clearPresence: vi.fn().mockResolvedValue(undefined),
	heartbeat: vi.fn(),
	onlineUsers: vi.fn().mockResolvedValue([]),
	sseHandler: vi.fn(),
	createRealtimeHub: vi.fn(),
	initRealtime: vi.fn(),
	workspaceEventChannel: vi.fn(),
	workspacePresenceKey: vi.fn(),
	workspacePresencePattern: vi.fn(),
}));

vi.mock("../../auth.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../../auth.js")>();
	return {
		...actual,
		requireAuth: (req: any, _res: any, next: any) => {
			req.user = mockCurrentUser;
			next();
		},
	};
});

import { pool } from "../../db/pool.js";
import { createErrorHandler } from "../../middleware/error-handler.js";
import { api } from "../../routes.js";

const WORKSPACE_ID = 7281; // Isolated from every other integration test.
const BASE = `/api/workspaces/${WORKSPACE_ID}`;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api", api);
app.use(createErrorHandler());

async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
	return (await pool.query(text, params)).rows as T[];
}

async function cleanupWorkspace() {
	await q("DELETE FROM card_events WHERE workspace_id = $1", [WORKSPACE_ID]);
	await q(
		"DELETE FROM tracker_phases WHERE project_id IN (SELECT id FROM tracker_projects WHERE workspace_id = $1)",
		[WORKSPACE_ID],
	);
	await q("DELETE FROM tracker_projects WHERE workspace_id = $1", [
		WORKSPACE_ID,
	]);
}

async function setupFixtures() {
	await q(
		`INSERT INTO users (id, username, display_name, password_hash)
		 VALUES ($1, $2, $2, 'hashed') ON CONFLICT (id) DO NOTHING`,
		[mockCurrentUser.id, mockCurrentUser.username],
	);
	await q(
		`INSERT INTO workspaces (id, name, owner_user_id, is_personal)
		 VALUES ($1, 'Icons', $2, false) ON CONFLICT (id) DO NOTHING`,
		[WORKSPACE_ID, mockCurrentUser.id],
	);
	await q(
		`INSERT INTO workspace_members (workspace_id, user_id, role)
		 VALUES ($1, $2, 'owner') ON CONFLICT (workspace_id, user_id) DO NOTHING`,
		[WORKSPACE_ID, mockCurrentUser.id],
	);
	await cleanupWorkspace();
}

async function listedIcon(projectId: number): Promise<string | null> {
	const res = await request(app).get(`${BASE}/tracker/projects`);
	expect(res.status).toBe(200);
	const project = res.body.find((p: { id: number }) => p.id === projectId);
	expect(project).toBeDefined();
	return project.icon;
}

describe.skipIf(!process.env.RUN_INTEGRATION)("project icon round-trip", () => {
	beforeEach(setupFixtures);

	afterAll(async () => {
		await cleanupWorkspace();
		await q("DELETE FROM workspace_members WHERE workspace_id = $1", [
			WORKSPACE_ID,
		]);
		await q("DELETE FROM workspaces WHERE id = $1", [WORKSPACE_ID]);
		await q("DELETE FROM users WHERE id = $1", [mockCurrentUser.id]);
		await pool.end();
	});

	it("persists an icon from create and returns it from GET", async () => {
		const created = await request(app)
			.post(`${BASE}/tracker/projects`)
			.send({ name: "Launch", icon: "rocket" });
		expect(created.status).toBe(201);
		expect(created.body.icon).toBe("rocket");
		expect(await listedIcon(created.body.id)).toBe("rocket");
	});

	it("returns icon null for a project created without one", async () => {
		const created = await request(app)
			.post(`${BASE}/tracker/projects`)
			.send({ name: "Plain" });
		expect(created.status).toBe(201);
		expect(await listedIcon(created.body.id)).toBeNull();
	});

	it("sets, changes and clears the icon through PATCH", async () => {
		const created = await request(app)
			.post(`${BASE}/tracker/projects`)
			.send({ name: "Roadmap" });
		let version = created.body.version;

		for (const icon of ["map", "calendar-days", null]) {
			const res = await request(app)
				.patch(`${BASE}/tracker/projects/${created.body.id}`)
				.send({ name: "Roadmap", version, icon });
			expect(res.status).toBe(200);
			expect(res.body.icon).toBe(icon);
			expect(await listedIcon(created.body.id)).toBe(icon);
			version = res.body.version;
		}
	});

	it("keeps the icon when a rename omits it", async () => {
		const created = await request(app)
			.post(`${BASE}/tracker/projects`)
			.send({ name: "Keep", icon: "star" });
		const res = await request(app)
			.patch(`${BASE}/tracker/projects/${created.body.id}`)
			.send({ name: "Keep renamed", version: created.body.version });
		expect(res.status).toBe(200);
		expect(await listedIcon(created.body.id)).toBe("star");
	});

	it("returns 409 for a stale version on an icon change", async () => {
		const created = await request(app)
			.post(`${BASE}/tracker/projects`)
			.send({ name: "Stale", icon: "star" });
		await request(app)
			.patch(`${BASE}/tracker/projects/${created.body.id}`)
			.send({ name: "Stale", version: created.body.version, icon: "map" });
		const stale = await request(app)
			.patch(`${BASE}/tracker/projects/${created.body.id}`)
			.send({ name: "Stale", version: created.body.version, icon: null });
		expect(stale.status).toBe(409);
		expect(await listedIcon(created.body.id)).toBe("map");
	});
});
