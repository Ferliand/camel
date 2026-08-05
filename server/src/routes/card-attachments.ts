import { Router } from "express";
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import multer from "multer";
import { db } from "../db/kysely.js";
import { requireWorkspaceMember } from "../middleware/workspace.js";
import { publishEvent } from "../realtime.js";
import { recordActivity } from "./helpers.js";

const UPLOADS_DIR = resolve(import.meta.dirname, "../../../uploads");
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

// Ensure uploads directory exists
if (!existsSync(UPLOADS_DIR)) {
	mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
	destination: (_req, _file, cb) => {
		cb(null, UPLOADS_DIR);
	},
	filename: (_req, file, cb) => {
		const ext = file.originalname.includes(".")
			? `.${file.originalname.split(".").pop()}`
			: "";
		cb(null, `${randomUUID()}${ext}`);
	},
});

const upload = multer({
	storage,
	limits: { fileSize: MAX_FILE_SIZE },
});

export const cardAttachmentsRouter = Router({ mergeParams: true });

// GET /:cardId/attachments — List attachments for a card
cardAttachmentsRouter.get(
	"/cards/:cardId/attachments",
	requireWorkspaceMember,
	async (req, res) => {
		const { workspaceId } = req.workspace!;
		const cardId = Number(req.params.cardId);
		if (Number.isNaN(cardId)) {
			return res.status(400).json({ error: "invalid card id" });
		}

		const attachments = await db
			.selectFrom("card_attachments")
			.select(["id", "original_filename", "mime_type", "size", "created_at", "uploaded_by"])
			.where("card_id", "=", cardId)
			.where("workspace_id", "=", workspaceId)
			.orderBy("created_at", "asc")
			.execute();

		res.json({
			attachments: attachments.map((a) => ({
				id: a.id,
				filename: a.original_filename,
				mimeType: a.mime_type,
				size: a.size,
				uploadedBy: a.uploaded_by,
				createdAt: a.created_at.toISOString(),
			})),
		});
	},
);

// POST /:cardId/attachments — Upload file
cardAttachmentsRouter.post(
	"/cards/:cardId/attachments",
	requireWorkspaceMember,
	(req, res, next) => {
		upload.single("file")(req, res, (err: unknown) => {
			if (err) {
				const uploadErr = err as Error & { code?: string };
				if (uploadErr.code === "LIMIT_FILE_SIZE") {
					return res
						.status(413)
						.json({ error: "File size must be under 10MB" });
				}
				return res
					.status(400)
					.json({ error: uploadErr.message || "Upload error" });
			}
			next();
		});
	},
	async (req, res) => {
		const { workspaceId } = req.workspace!;
		const cardId = Number(req.params.cardId);
		if (Number.isNaN(cardId)) {
			return res.status(400).json({ error: "invalid card id" });
		}

		if (!req.file) {
			return res.status(400).json({ error: "file is required" });
		}

		// Verify card exists in workspace
		const card = await db
			.selectFrom("cards")
			.select("id")
			.where("id", "=", cardId)
			.where("workspace_id", "=", workspaceId)
			.where("deleted_at", "is", null)
			.executeTakeFirst();

		if (!card) {
			// Clean up uploaded file
			unlinkSync(req.file.path);
			return res.status(404).json({ error: "card not found" });
		}

		const inserted = await db
			.insertInto("card_attachments")
			.values({
				card_id: cardId,
				workspace_id: workspaceId,
				filename: req.file.filename,
				original_filename: req.file.originalname,
				mime_type: req.file.mimetype,
				size: req.file.size,
				uploaded_by: req.user!.id,
			})
			.returning([
				"id",
				"filename",
				"original_filename",
				"mime_type",
				"size",
				"created_at",
			])
			.executeTakeFirstOrThrow();

		await recordActivity(db, req.user!, workspaceId, "create", {
			cardId,
			payload: {
				cardTitle: "attachment",
				attachmentId: inserted.id,
				action: "attachment_added",
			},
		});

		await publishEvent(workspaceId, {
			type: "card.attachment.added",
			actor: req.user!,
			cardId,
			payload: { attachmentId: inserted.id },
		});

		res.status(201).json({
			id: inserted.id,
			filename: inserted.filename,
			originalFilename: inserted.original_filename,
			mimeType: inserted.mime_type,
			size: inserted.size,
			createdAt: inserted.created_at.toISOString(),
		});
	},
);

// GET /:cardId/attachments/:attachmentId — Download file
cardAttachmentsRouter.get(
	"/cards/:cardId/attachments/:attachmentId",
	requireWorkspaceMember,
	async (req, res) => {
		const { workspaceId } = req.workspace!;
		const cardId = Number(req.params.cardId);
		const attachmentId = Number(req.params.attachmentId);
		if (Number.isNaN(cardId) || Number.isNaN(attachmentId)) {
			return res.status(400).json({ error: "invalid id" });
		}

		const attachment = await db
			.selectFrom("card_attachments")
			.select(["filename", "original_filename", "mime_type", "size"])
			.where("id", "=", attachmentId)
			.where("card_id", "=", cardId)
			.where("workspace_id", "=", workspaceId)
			.executeTakeFirst();

		if (!attachment) {
			return res.status(404).json({ error: "attachment not found" });
		}

		const filePath = join(UPLOADS_DIR, attachment.filename);
		if (!existsSync(filePath)) {
			return res.status(404).json({ error: "file not found on disk" });
		}

		res.setHeader("Content-Type", attachment.mime_type);
		res.setHeader(
			"Content-Disposition",
			`attachment; filename="${attachment.original_filename}"`,
		);
		res.setHeader("Content-Length", attachment.size);
		res.sendFile(filePath);
	},
);

// DELETE /:cardId/attachments/:attachmentId — Delete attachment
cardAttachmentsRouter.delete(
	"/cards/:cardId/attachments/:attachmentId",
	requireWorkspaceMember,
	async (req, res) => {
		const { workspaceId } = req.workspace!;
		const cardId = Number(req.params.cardId);
		const attachmentId = Number(req.params.attachmentId);
		if (Number.isNaN(cardId) || Number.isNaN(attachmentId)) {
			return res.status(400).json({ error: "invalid id" });
		}

		const attachment = await db
			.selectFrom("card_attachments")
			.select(["id", "filename", "uploaded_by", "card_id"])
			.where("id", "=", attachmentId)
			.where("card_id", "=", cardId)
			.where("workspace_id", "=", workspaceId)
			.executeTakeFirst();

		if (!attachment) {
			return res.status(404).json({ error: "attachment not found" });
		}

		// Check authorization: uploader or card creator
		const isUploader = attachment.uploaded_by === req.user!.id;
		if (!isUploader) {
			// Check if user is card creator (first 'create' event for this card)
			const createEvent = await db
				.selectFrom("card_events")
				.select("actor_id")
				.where("card_id", "=", cardId)
				.where("workspace_id", "=", workspaceId)
				.where("event_type", "=", "create")
				.orderBy("created_at", "asc")
				.executeTakeFirst();
			const isCreator = createEvent?.actor_id === req.user!.id;
			if (!isCreator) {
				return res.status(403).json({ error: "only uploader or card creator can delete attachments" });
			}
		}

		// Delete file from disk
		const filePath = join(UPLOADS_DIR, attachment.filename);
		if (existsSync(filePath)) {
			unlinkSync(filePath);
		}

		// Delete database record
		await db
			.deleteFrom("card_attachments")
			.where("id", "=", attachmentId)
			.execute();

		await recordActivity(db, req.user!, workspaceId, "delete", {
			cardId,
			payload: {
				cardTitle: "attachment",
				attachmentId,
				action: "attachment_removed",
			},
		});

		await publishEvent(workspaceId, {
			type: "card.attachment.deleted",
			actor: req.user!,
			cardId,
			payload: { attachmentId },
		});

		res.status(204).end();
	},
);
