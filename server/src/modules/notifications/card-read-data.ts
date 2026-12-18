import { sql } from "kysely";
import type { DBExecutor } from "../../db/kysely.js";
import { COMMENT_NOTIFICATION_TYPES } from "./comment-notifications.js";

export async function markCardCommentNotificationsRead(
	dbExec: DBExecutor,
	workspaceId: number,
	userId: number,
	cardId: number,
): Promise<number[]> {
	const rows = await dbExec
		.updateTable("notifications")
		.set({ read_at: sql`now()` })
		.where("user_id", "=", userId)
		.where("workspace_id", "=", workspaceId)
		.where("card_id", "=", cardId)
		.where("type", "in", [...COMMENT_NOTIFICATION_TYPES])
		.where("read_at", "is", null)
		.returning("id")
		.execute();
	return rows.map((row) => row.id);
}

export async function countUnreadNotifications(
	dbExec: DBExecutor,
	workspaceId: number,
	userId: number,
): Promise<number> {
	const row = await dbExec
		.selectFrom("notifications")
		.select(sql<number>`count(*)::int`.as("count"))
		.where("user_id", "=", userId)
		.where("workspace_id", "=", workspaceId)
		.where("read_at", "is", null)
		.where("source_deleted", "=", false)
		.executeTakeFirstOrThrow();
	return Number(row.count ?? 0);
}
