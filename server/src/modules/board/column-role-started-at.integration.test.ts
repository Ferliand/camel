// Integration coverage for #284 decision D2: entering a column whose effective
// slot is not backlog stamps started_at when it is NULL, independent of
// position, and an existing started_at is never cleared.
import "dotenv/config";
import { describe, expect, it } from "vitest";
import type { AuthUser } from "../../auth.js";
import { applyBoardCardStatusChange } from "../../core/board-card-status-change.js";
import { db } from "../../db/kysely.js";
import {
	addCard,
	app,
	insertColumns,
	installDatabaseHooks,
	mockTestUser,
	readCard,
	request,
	statusId,
	WORKSPACE_ID,
} from "./columns-is-done-remap.test-support.js";

installDatabaseHooks();

async function moveCard(cardId: number, toColumnId: number) {
	const response = await request(app)
		.post(`/api/workspaces/${WORKSPACE_ID}/cards/${cardId}/move`)
		.send({ toColumnId, index: 0 });
	expect(response.status).toBe(200);
}

// Roles disagree with position: the todo column is leftmost, backlog rightmost.
async function roleBoard() {
	const [ready, doing, inbox] = await insertColumns([
		{ title: "Ready", position: 1000, isDone: false, statusRole: "todo" },
		{
			title: "Doing",
			position: 2000,
			isDone: false,
			statusRole: "in_progress",
		},
		{ title: "Inbox", position: 3000, isDone: false, statusRole: "backlog" },
	]);
	return { ready, doing, inbox };
}

describe.skipIf(!process.env.RUN_INTEGRATION)(
	"started_at follows the column role",
	() => {
		it("stamps a move into the first-position todo column", async () => {
			const { ready, inbox } = await roleBoard();
			const cardId = await addCard(inbox, "backlog");

			await moveCard(cardId, ready);

			expect((await readCard(cardId)).started_at).toBeInstanceOf(Date);
		});

		it("does not stamp a move into the last-position backlog column and never clears it", async () => {
			const { ready, doing, inbox } = await roleBoard();
			const unstarted = await addCard(ready, "todo");
			await moveCard(unstarted, inbox);
			expect((await readCard(unstarted)).started_at).toBeNull();

			const started = await addCard(
				doing,
				"in_progress",
				1,
				"2026-01-02T00:00:00Z",
			);
			await moveCard(started, inbox);
			expect((await readCard(started)).started_at?.toISOString()).toBe(
				"2026-01-02T00:00:00.000Z",
			);
		});

		it("stamps a same-column reorder in a non-backlog column", async () => {
			const { doing } = await roleBoard();
			const cardId = await addCard(doing, "in_progress");

			await moveCard(cardId, doing);

			expect((await readCard(cardId)).started_at).toBeInstanceOf(Date);
		});

		it("applies the same rule to Tracker and My Work status changes", async () => {
			const { ready, inbox } = await roleBoard();
			const cardId = await addCard(inbox, "backlog");

			const todoChange = await db.transaction().execute(async (trx) =>
				applyBoardCardStatusChange(trx, {
					workspaceId: WORKSPACE_ID,
					actor: mockTestUser as AuthUser,
					cardId,
					targetStatusId: await statusId("todo"),
				}),
			);
			expect(todoChange).toMatchObject({ kind: "ok", moved: true });
			const card = await readCard(cardId);
			expect(card.column_id).toBe(ready);
			expect(card.started_at).toBeInstanceOf(Date);
		});
	},
);
