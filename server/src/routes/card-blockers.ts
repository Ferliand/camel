import { Router } from "express";
import { sql } from "kysely";
import { z } from "zod";
import { db } from "../db/kysely.js";
import { requireWorkspaceMember } from "../middleware/workspace.js";
import { publishEvent } from "../realtime.js";
import { recordActivity } from "./helpers.js";

export const blockerRequest = z.object({
	version: z.number().int().positive(),
	blocker: z
		.object({
			reason: z.string().trim().min(1).max(500),
			ownerId: z.number().int().positive(),
			followUpDate: z.iso.date().nullable().default(null),
		})
		.nullable(),
});

export type CardBlocker = NonNullable<
	z.infer<typeof blockerRequest>["blocker"]
> & {
	ownerName: string;
	startedAt: string;
};

export const cardBlockerRouter = Router({ mergeParams: true });

cardBlockerRouter.put(
	"/cards/:id/blocker",
	requireWorkspaceMember,
	async (req, res) => {
		const { workspaceId } = req.workspace!;
		const cardId = Number(req.params.id);
		const parsed = blockerRequest.safeParse(req.body);
		if (!Number.isSafeInteger(cardId) || cardId <= 0 || !parsed.success) {
			return res.status(400).json({
				error:
					"Provide a task version, a blocker reason, a workspace member, and a valid follow-up date if applicable.",
			});
		}
		const { blocker, version } = parsed.data;
		const actor = req.user!;
		const result = await db.transaction().execute(async (trx) => {
			const card = await trx
				.selectFrom("cards")
				.select(["title", "version"])
				.where("id", "=", cardId)
				.where("workspace_id", "=", workspaceId)
				.where("deleted_at", "is", null)
				.forUpdate()
				.executeTakeFirst();
			if (!card) return "missing";
			if (card.version !== version) return "conflict";

			const last = await trx
				.selectFrom("card_events")
				.select("event_type")
				.where("workspace_id", "=", workspaceId)
				.where("card_id", "=", cardId)
				.where("event_type", "in", ["block", "unblock"])
				.orderBy("id", "desc")
				.executeTakeFirst();
			if ((last?.event_type === "block") === Boolean(blocker))
				return "unchanged";

			let details: Omit<CardBlocker, "startedAt"> | null = null;
			if (blocker) {
				const owner = await trx
					.selectFrom("workspace_members as member")
					.innerJoin("users as owner", "owner.id", "member.user_id")
					.select("owner.display_name")
					.where("member.workspace_id", "=", workspaceId)
					.where("member.user_id", "=", blocker.ownerId)
					.executeTakeFirst();
				if (!owner) return "invalid_owner";
				details = { ...blocker, ownerName: owner.display_name };
			}
			await trx
				.updateTable("cards")
				.set({ version: sql`version + 1` })
				.where("id", "=", cardId)
				.execute();
			await recordActivity(
				trx,
				actor,
				workspaceId,
				details ? "block" : "unblock",
				{
					cardId,
					payload: { cardTitle: card.title, blocker: details },
				},
			);
			return "updated";
		});

		if (result === "missing")
			return res.status(404).json({ error: "Card not found." });
		if (result === "invalid_owner")
			return res
				.status(400)
				.json({ error: "Choose an owner from this workspace." });
		if (result === "conflict") {
			return res.status(409).json({
				code: "version_conflict",
				error: "This card changed. Reload it and try again.",
			});
		}
		if (result === "updated")
			await publishEvent(workspaceId, { type: "card.updated", actor, cardId });
		res.sendStatus(204);
	},
);
