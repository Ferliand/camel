import { Router } from "express";
import { sql } from "kysely";
import {
	neighborsAt,
	POSITION_GAP,
	positionBetween,
	rebalance,
} from "../core/position.js";
import { db } from "../db/kysely.js";
import { requireWorkspaceMember } from "../middleware/workspace.js";
import { publishEvent } from "../realtime.js";
import { parseWorkspaceId, recordActivity } from "./helpers.js";

export const checklistRouter = Router({ mergeParams: true });

// Helper to get card ID from params
function getCardId(req: { params: { cardId?: string } }): number | null {
	const id = Number(req.params.cardId);
	return Number.isNaN(id) ? null : id;
}

// GET /api/workspaces/:id/cards/:cardId/checklist
checklistRouter.get(
	"/cards/:cardId/checklist",
	requireWorkspaceMember,
	async (req, res) => {
		const workspaceId = parseWorkspaceId(
			(req.params as { workspaceId: string }).workspaceId,
		);
		if (workspaceId === null) {
			return res.status(400).json({ error: "workspaceId must be an integer" });
		}

		const cardId = getCardId(req);
		if (cardId === null) {
			return res.status(400).json({ error: "invalid card id" });
		}

		// Verify card exists and belongs to workspace
		const card = await db
			.selectFrom("cards")
			.select("id")
			.where("id", "=", cardId)
			.where("workspace_id", "=", workspaceId)
			.where("deleted_at", "is", null)
			.executeTakeFirst();

		if (!card) {
			return res.status(404).json({ error: "card not found" });
		}

		const items = await db
			.selectFrom("checklist_items")
			.select([
				"id",
				"card_id",
				"text",
				"done",
				"position",
				"assignee_id",
				sql<string | null>`due_date::text`.as("due_date"),
				"created_at",
				"done_at",
				"version",
			])
			.where("card_id", "=", cardId)
			.orderBy("position")
			.execute();

		res.json({
			items: items.map((item) => ({
				id: item.id,
				cardId: item.card_id,
				text: item.text,
				done: item.done,
				position: item.position,
				assigneeId: item.assignee_id,
				dueDate: item.due_date,
				createdAt: item.created_at,
				doneAt: item.done_at,
				version: item.version,
			})),
		});
	},
);

// POST /api/workspaces/:id/cards/:cardId/checklist
checklistRouter.post(
	"/cards/:cardId/checklist",
	requireWorkspaceMember,
	async (req, res) => {
		const workspaceId = parseWorkspaceId(
			(req.params as { workspaceId: string }).workspaceId,
		);
		if (workspaceId === null) {
			return res.status(400).json({ error: "workspaceId must be an integer" });
		}

		const cardId = getCardId(req);
		if (cardId === null) {
			return res.status(400).json({ error: "invalid card id" });
		}

		const { text } = req.body ?? {};
		if (!text || typeof text !== "string" || text.trim() === "") {
			return res.status(400).json({ error: "text is required" });
		}

		// Verify card exists and belongs to workspace
		const card = await db
			.selectFrom("cards")
			.select("id")
			.where("id", "=", cardId)
			.where("workspace_id", "=", workspaceId)
			.where("deleted_at", "is", null)
			.executeTakeFirst();

		if (!card) {
			return res.status(404).json({ error: "card not found" });
		}

		// Get max position for this card's checklist
		const maxPos = await db
			.selectFrom("checklist_items")
			.select(sql<number>`COALESCE(MAX(position), 0)`.as("max_pos"))
			.where("card_id", "=", cardId)
			.executeTakeFirst();

		const position = (maxPos?.max_pos ?? 0) + POSITION_GAP;

		const inserted = await db
			.insertInto("checklist_items")
			.values({
				card_id: cardId,
				text: text.trim(),
				position,
			})
			.returning([
				"id",
				"card_id",
				"text",
				"done",
				"position",
				"assignee_id",
				sql<string | null>`due_date::text`.as("due_date"),
				"created_at",
				"done_at",
				"version",
			])
			.executeTakeFirstOrThrow();

		await publishEvent(workspaceId, {
			type: "card.checklist.added",
			actor: req.user!,
			cardId,
			itemId: inserted.id,
		});

		res.status(201).json({
			id: inserted.id,
			cardId: inserted.card_id,
			text: inserted.text,
			done: inserted.done,
			position: inserted.position,
			assigneeId: inserted.assignee_id,
			dueDate: inserted.due_date,
			createdAt: inserted.created_at,
			doneAt: inserted.done_at,
			version: inserted.version,
		});
	},
);

// PATCH /api/workspaces/:id/cards/:cardId/checklist/:itemId
checklistRouter.patch(
	"/cards/:cardId/checklist/:itemId",
	requireWorkspaceMember,
	async (req, res) => {
		const workspaceId = parseWorkspaceId(
			(req.params as { workspaceId: string }).workspaceId,
		);
		if (workspaceId === null) {
			return res.status(400).json({ error: "workspaceId must be an integer" });
		}

		const cardId = getCardId(req);
		if (cardId === null) {
			return res.status(400).json({ error: "invalid card id" });
		}

		const itemId = Number(req.params.itemId);
		if (Number.isNaN(itemId)) {
			return res.status(400).json({ error: "invalid item id" });
		}

		const body = (req.body ?? {}) as Record<string, unknown>;
		const { text, done, version } = body;

		if (text !== undefined && (typeof text !== "string" || text.trim() === "")) {
			return res.status(400).json({ error: "text cannot be empty" });
		}

		if (done !== undefined && typeof done !== "boolean") {
			return res.status(400).json({ error: "done must be a boolean" });
		}

		if (version !== undefined && !Number.isInteger(version)) {
			return res.status(400).json({ error: "version must be an integer" });
		}

		// Verify item exists and belongs to card in workspace
		const item = await db
			.selectFrom("checklist_items")
			.innerJoin("cards", "cards.id", "checklist_items.card_id")
			.select([
				"checklist_items.id",
				"checklist_items.version",
				"checklist_items.done",
			])
			.where("checklist_items.id", "=", itemId)
			.where("checklist_items.card_id", "=", cardId)
			.where("cards.workspace_id", "=", workspaceId)
			.where("cards.deleted_at", "is", null)
			.executeTakeFirst();

		if (!item) {
			return res.status(404).json({ error: "item not found" });
		}

		if (version !== undefined && item.version !== version) {
			return res.status(409).json({
				error: "Someone else updated this item first.",
				code: "version_conflict",
			});
		}

		const updates: Record<string, unknown> = {
			version: sql`version + 1`,
		};

		if (text !== undefined) {
			updates.text = (text as string).trim();
		}

		if (done !== undefined) {
			updates.done = done;
			// Set done_at when marking as done, clear when unmarking
			if (done && !item.done) {
				updates.done_at = sql`now()`;
			} else if (!done && item.done) {
				updates.done_at = null;
			}
		}

		const updated = await db
			.updateTable("checklist_items")
			.set(updates)
			.where("id", "=", itemId)
			.returning([
				"id",
				"card_id",
				"text",
				"done",
				"position",
				"assignee_id",
				sql<string | null>`due_date::text`.as("due_date"),
				"created_at",
				"done_at",
				"version",
			])
			.executeTakeFirst();

		if (!updated) {
			return res.status(404).json({ error: "item not found" });
		}

		await publishEvent(workspaceId, {
			type: "card.checklist.updated",
			actor: req.user!,
			cardId,
			itemId: updated.id,
		});

		res.json({
			id: updated.id,
			cardId: updated.card_id,
			text: updated.text,
			done: updated.done,
			position: updated.position,
			assigneeId: updated.assignee_id,
			dueDate: updated.due_date,
			createdAt: updated.created_at,
			doneAt: updated.done_at,
			version: updated.version,
		});
	},
);

// DELETE /api/workspaces/:id/cards/:cardId/checklist/:itemId
checklistRouter.delete(
	"/cards/:cardId/checklist/:itemId",
	requireWorkspaceMember,
	async (req, res) => {
		const workspaceId = parseWorkspaceId(
			(req.params as { workspaceId: string }).workspaceId,
		);
		if (workspaceId === null) {
			return res.status(400).json({ error: "workspaceId must be an integer" });
		}

		const cardId = getCardId(req);
		if (cardId === null) {
			return res.status(400).json({ error: "invalid card id" });
		}

		const itemId = Number(req.params.itemId);
		if (Number.isNaN(itemId)) {
			return res.status(400).json({ error: "invalid item id" });
		}

		// Verify item exists and belongs to card in workspace
		const item = await db
			.selectFrom("checklist_items")
			.innerJoin("cards", "cards.id", "checklist_items.card_id")
			.select(["checklist_items.id"])
			.where("checklist_items.id", "=", itemId)
			.where("checklist_items.card_id", "=", cardId)
			.where("cards.workspace_id", "=", workspaceId)
			.where("cards.deleted_at", "is", null)
			.executeTakeFirst();

		if (!item) {
			return res.status(404).json({ error: "item not found" });
		}

		await db
			.deleteFrom("checklist_items")
			.where("id", "=", itemId)
			.execute();

		await publishEvent(workspaceId, {
			type: "card.checklist.deleted",
			actor: req.user!,
			cardId,
			itemId,
		});

		res.status(204).end();
	},
);
