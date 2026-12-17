import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
	type CollabFixture,
	dropCollabWorkspaces,
	insertCard,
	setupCollabFixture,
} from "../../db/collab-fixture.test-support.js";
import { db } from "../../db/kysely.js";
import { pool } from "../../db/pool.js";
import {
	countUnreadNotifications,
	markCardCommentNotificationsRead,
} from "./card-read-data.js";

const BASE = 2420;
let fx: CollabFixture;

async function notification(
	userId: number,
	workspaceId: number,
	cardId: number,
	type: string,
	options: { readAt?: Date; sourceDeleted?: boolean } = {},
) {
	const { rows } = await pool.query(
		`INSERT INTO notifications
     (user_id, workspace_id, card_id, type, title, read_at, source_deleted)
     VALUES ($1, $2, $3, $4, 'test', $5, $6) RETURNING id`,
		[
			userId,
			workspaceId,
			cardId,
			type,
			options.readAt ?? null,
			options.sourceDeleted ?? false,
		],
	);
	return rows[0].id as number;
}

beforeEach(async () => {
	fx = await setupCollabFixture(BASE);
});

afterAll(async () => {
	if (!process.env.RUN_INTEGRATION) return;
	await dropCollabWorkspaces(BASE);
});

describe.skipIf(!process.env.RUN_INTEGRATION)(
	"card comment notification read data",
	() => {
		it("marks only this user's unread comment notifications for this card", async () => {
			const cardId = await insertCard(fx.workspaceId, fx.columnId, "Target");
			const otherCardId = await insertCard(
				fx.workspaceId,
				fx.columnId,
				"Other",
			);
			const markedIds = await Promise.all([
				notification(fx.member.id, fx.workspaceId, cardId, "mentioned"),
				notification(fx.member.id, fx.workspaceId, cardId, "replied"),
				notification(fx.member.id, fx.workspaceId, cardId, "commented", {
					sourceDeleted: true,
				}),
			]);
			const otherUser = await notification(
				fx.outsider.id,
				fx.workspaceId,
				cardId,
				"mentioned",
			);
			const otherCard = await notification(
				fx.member.id,
				fx.workspaceId,
				otherCardId,
				"mentioned",
			);
			const otherWorkspace = await notification(
				fx.member.id,
				fx.foreignWorkspaceId,
				cardId,
				"mentioned",
			);
			const nonComment = await notification(
				fx.member.id,
				fx.workspaceId,
				cardId,
				"card_assigned",
			);
			const originalReadAt = new Date("2026-12-01T00:00:00.000Z");
			const alreadyRead = await notification(
				fx.member.id,
				fx.workspaceId,
				cardId,
				"mentioned",
				{ readAt: originalReadAt },
			);

			const returnedIds = await markCardCommentNotificationsRead(
				db,
				fx.workspaceId,
				fx.member.id,
				cardId,
			);
			expect(returnedIds.sort((a, b) => a - b)).toEqual(
				markedIds.sort((a, b) => a - b),
			);
			const { rows } = await pool.query(
				"SELECT id, read_at FROM notifications WHERE id = ANY($1)",
				[
					[
						...markedIds,
						otherUser,
						otherCard,
						otherWorkspace,
						nonComment,
						alreadyRead,
					],
				],
			);
			const byId = new Map(rows.map((row) => [row.id as number, row.read_at]));
			for (const id of markedIds) expect(byId.get(id)).not.toBeNull();
			for (const id of [otherUser, otherCard, otherWorkspace, nonComment])
				expect(byId.get(id)).toBeNull();
			expect(new Date(byId.get(alreadyRead) as Date).toISOString()).toBe(
				originalReadAt.toISOString(),
			);
			expect(
				await markCardCommentNotificationsRead(
					db,
					fx.workspaceId,
					fx.member.id,
					cardId,
				),
			).toEqual([]);
		});

		it("counts unread notifications for only this user and workspace", async () => {
			const firstCardId = await insertCard(
				fx.workspaceId,
				fx.columnId,
				"First",
			);
			const secondCardId = await insertCard(
				fx.workspaceId,
				fx.columnId,
				"Second",
			);
			const thirdCardId = await insertCard(
				fx.workspaceId,
				fx.columnId,
				"Third",
			);
			const foreignCardId = await insertCard(
				fx.foreignWorkspaceId,
				fx.foreignColumnId,
				"Foreign",
			);
			const before = await countUnreadNotifications(
				db,
				fx.workspaceId,
				fx.member.id,
			);
			await notification(
				fx.member.id,
				fx.workspaceId,
				firstCardId,
				"mentioned",
			);
			await notification(
				fx.member.id,
				fx.workspaceId,
				secondCardId,
				"commented",
				{
					readAt: new Date(),
				},
			);
			await notification(
				fx.outsider.id,
				fx.workspaceId,
				thirdCardId,
				"mentioned",
			);
			await notification(
				fx.member.id,
				fx.foreignWorkspaceId,
				foreignCardId,
				"mentioned",
			);

			expect(
				await countUnreadNotifications(db, fx.workspaceId, fx.member.id),
			).toBe(before + 1);
		});
	},
);
