// Requires PostgreSQL. Gated behind RUN_INTEGRATION=1.
// Run: make test-focused WORKSPACE=server FILE=src/db/column-status-role-migration.integration.test.ts (with RUN_INTEGRATION=1)
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mapColumnSlots } from "../core/column-status-map.js";
import { pool } from "./pool.js";

const schemaSql = readFileSync(
	new URL("./schema.sql", import.meta.url),
	"utf8",
);
const agentSchemaSql = readFileSync(
	new URL("./agent-schema.sql", import.meta.url),
	"utf8",
);
const chatSchemaSql = readFileSync(
	new URL("./chat-schema.sql", import.meta.url),
	"utf8",
);

const suffix = `${process.pid}_${randomUUID().replaceAll("-", "")}`;
const FULL_SCHEMA = `column_role_full_${suffix}`;
const BASE_SCHEMA = `column_role_base_${suffix}`;

type Client = Awaited<ReturnType<typeof pool.connect>>;
type ColumnRow = {
	id: number;
	title: string;
	position: number;
	is_done: boolean;
	board_id: number | null;
	status_role: string | null;
};

async function withSchema<T>(
	schema: string,
	fn: (client: Client) => Promise<T>,
) {
	const client = await pool.connect();
	try {
		await client.query(`SET search_path TO ${schema}, public`);
		return await fn(client);
	} finally {
		client.release();
	}
}

async function applyAll(client: Client) {
	await client.query("BEGIN");
	await client.query(schemaSql);
	await client.query(agentSchemaSql);
	await client.query(chatSchemaSql);
	await client.query("COMMIT");
}

async function createWorkspace(client: Client) {
	const user = await client.query<{ id: number }>(
		`INSERT INTO users (username, display_name, password_hash)
		 VALUES ($1, 'Role Fixture', 'x') RETURNING id`,
		[`role-${randomUUID()}`],
	);
	const ws = await client.query<{ id: number }>(
		`INSERT INTO workspaces (name, owner_user_id) VALUES ('Roles', $1) RETURNING id`,
		[user.rows[0].id],
	);
	return { userId: user.rows[0].id, workspaceId: ws.rows[0].id };
}

async function readColumns(client: Client, workspaceId: number) {
	const result = await client.query<ColumnRow>(
		`SELECT id, title, position, is_done, board_id, status_role
		 FROM columns WHERE workspace_id = $1 ORDER BY id`,
		[workspaceId],
	);
	return result.rows;
}

function effectiveSlot(column: ColumnRow) {
	return column.is_done ? "done" : column.status_role;
}

function positionalSlots(columns: readonly ColumnRow[]) {
	const byBoard = new Map<number | null, ColumnRow[]>();
	for (const column of columns) {
		byBoard.set(column.board_id, [
			...(byBoard.get(column.board_id) ?? []),
			column,
		]);
	}
	const slots = new Map<number, string>();
	for (const boardColumns of byBoard.values()) {
		for (const [id, slot] of mapColumnSlots(boardColumns)) slots.set(id, slot);
	}
	return slots;
}

describe.skipIf(!process.env.RUN_INTEGRATION)(
	"columns.status_role migration (real PostgreSQL)",
	() => {
		beforeAll(async () => {
			await pool.query(`CREATE SCHEMA ${FULL_SCHEMA}`);
			await pool.query(`CREATE SCHEMA ${BASE_SCHEMA}`);
		});
		afterAll(async () => {
			await pool.query(`DROP SCHEMA IF EXISTS ${FULL_SCHEMA} CASCADE`);
			await pool.query(`DROP SCHEMA IF EXISTS ${BASE_SCHEMA} CASCADE`);
			await pool.end();
		});

		it("backfills the positional mapping per board and re-runs as a no-op", async () => {
			await withSchema(FULL_SCHEMA, async (client) => {
				await applyAll(client);
				const { userId, workspaceId } = await createWorkspace(client);
				const board = await client.query<{ id: number }>(
					`INSERT INTO agent_boards (workspace_id, user_id, original_intent)
					 VALUES ($1, $2, 'fixture') RETURNING id`,
					[workspaceId, userId],
				);
				const agentBoardId = board.rows[0].id;

				// Simulate a database from before this migration.
				await client.query(
					"DROP TRIGGER IF EXISTS columns_status_role_default ON columns",
				);
				await client.query("ALTER TABLE columns DROP COLUMN status_role");

				const human: Array<[string, number, boolean]> = [
					["H done first", 50, true],
					["H backlog", 100, false],
					["H tie a", 200, false],
					["H tie b", 200, false],
					["H review", 900, false],
				];
				const agent: Array<[string, number, boolean]> = [
					["A backlog", 10, false],
					["A done middle", 20, true],
					["A todo", 30, false],
					["A in progress", 40, false],
					["A done last", 50, true],
				];
				for (const [title, position, isDone] of human) {
					await client.query(
						`INSERT INTO columns (workspace_id, title, position, is_done)
						 VALUES ($1, $2, $3, $4)`,
						[workspaceId, title, position, isDone],
					);
				}
				for (const [title, position, isDone] of agent) {
					await client.query(
						`INSERT INTO columns (workspace_id, board_id, title, position, is_done)
						 VALUES ($1, $2, $3, $4, $5)`,
						[workspaceId, agentBoardId, title, position, isDone],
					);
				}

				await applyAll(client);
				const migrated = await readColumns(client, workspaceId);
				const expected = positionalSlots(migrated);
				for (const column of migrated) {
					expect(column.status_role, column.title).not.toBeNull();
					expect(effectiveSlot(column), column.title).toBe(
						expected.get(column.id),
					);
					if (column.is_done) {
						expect(column.status_role, column.title).toBe("in_progress");
					}
				}
				const byTitle = new Map(migrated.map((c) => [c.title, c.status_role]));
				expect(byTitle.get("H backlog")).toBe("backlog");
				expect(byTitle.get("H tie a")).toBe("todo");
				expect(byTitle.get("H tie b")).toBe("in_progress");
				expect(byTitle.get("A todo")).toBe("todo");

				const snapshot = await client.query(
					`SELECT id, xmin::text AS xmin, status_role FROM columns
					 WHERE workspace_id = $1 ORDER BY id`,
					[workspaceId],
				);
				await applyAll(client);
				const rerun = await client.query(
					`SELECT id, xmin::text AS xmin, status_role FROM columns
					 WHERE workspace_id = $1 ORDER BY id`,
					[workspaceId],
				);
				expect(rerun.rows).toEqual(snapshot.rows);

				await expect(
					client.query(
						`INSERT INTO columns (workspace_id, title, position, status_role)
						 VALUES ($1, 'Bad', 1, 'done')`,
						[workspaceId],
					),
				).rejects.toThrow(/columns_status_role_check/);
			});
		});

		it("defaults omitted roles to the first missing backlog/todo per board", async () => {
			await withSchema(FULL_SCHEMA, async (client) => {
				const { userId, workspaceId } = await createWorkspace(client);
				const insert = (title: string, position: number, extra = "") =>
					client.query<{ status_role: string }>(
						`INSERT INTO columns (workspace_id, title, position${extra ? ", is_done" : ""})
						 VALUES ($1, $2, $3${extra ? ", true" : ""}) RETURNING status_role`,
						[workspaceId, title, position],
					);

				expect((await insert("Done", 1, "done")).rows[0].status_role).toBe(
					"in_progress",
				);
				expect((await insert("One", 2)).rows[0].status_role).toBe("backlog");
				expect((await insert("Two", 3)).rows[0].status_role).toBe("todo");
				expect((await insert("Three", 4)).rows[0].status_role).toBe(
					"in_progress",
				);
				const explicit = await client.query<{ status_role: string }>(
					`INSERT INTO columns (workspace_id, title, position, status_role)
					 VALUES ($1, 'Explicit', 5, 'backlog') RETURNING status_role`,
					[workspaceId],
				);
				expect(explicit.rows[0].status_role).toBe("backlog");

				// A separate board starts its own D3 sequence, also for multi-row inserts.
				const board = await client.query<{ id: number }>(
					`INSERT INTO agent_boards (workspace_id, user_id, original_intent)
					 VALUES ($1, $2, 'fixture') RETURNING id`,
					[workspaceId, userId],
				);
				const multi = await client.query<{
					title: string;
					status_role: string;
				}>(
					`INSERT INTO columns (workspace_id, board_id, title, position)
					 VALUES ($1, $2, 'B1', 1), ($1, $2, 'B2', 2), ($1, $2, 'B3', 3)
					 RETURNING title, status_role`,
					[workspaceId, board.rows[0].id],
				);
				expect(multi.rows.map((r) => r.status_role)).toEqual([
					"backlog",
					"todo",
					"in_progress",
				]);
			});
		});

		it("works on a base-schema-only database without board_id", async () => {
			await withSchema(BASE_SCHEMA, async (client) => {
				await client.query(schemaSql);
				await client.query(schemaSql);
				const { workspaceId } = await createWorkspace(client);
				const roles: string[] = [];
				for (const [title, position] of [
					["One", 1],
					["Two", 2],
					["Three", 3],
				] as const) {
					const row = await client.query<{ status_role: string }>(
						`INSERT INTO columns (workspace_id, title, position)
						 VALUES ($1, $2, $3) RETURNING status_role`,
						[workspaceId, title, position],
					);
					roles.push(row.rows[0].status_role);
				}
				expect(roles).toEqual(["backlog", "todo", "in_progress"]);
			});
		});
	},
);
