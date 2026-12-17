import { Router } from "express";
import { db } from "../../db/kysely.js";
import { requireWorkspaceMember } from "../../middleware/workspace.js";
import { parseWith, sendValidationError } from "../../validators/http.js";
import { positiveIdParam } from "../../validators/schemas.js";
import { getThread, listThreads } from "./threads-data.js";
import { threadsQuery } from "./threads-schemas.js";

export type { ThreadPage, ThreadSummary } from "./threads-data.js";

export const messagesRouter = Router({ mergeParams: true });

// Scoped to /messages so the guard never runs for sibling routers that share
// the /workspaces/:workspaceId mount.
messagesRouter.use("/messages", requireWorkspaceMember);

messagesRouter.get("/messages/threads", async (req, res) => {
	const parsed = parseWith(threadsQuery, req.query);
	if (!parsed.ok) return sendValidationError(res, parsed.body);
	res.json(
		await listThreads(
			db,
			req.workspace!.workspaceId,
			req.user!.id,
			parsed.data,
		),
	);
});

messagesRouter.get("/messages/threads/:cardId", async (req, res) => {
	const parsed = parseWith(
		positiveIdParam("cardId must be a valid card id").refine(
			(value) => value <= 2147483647,
			{ error: "cardId must be a valid card id" },
		),
		req.params.cardId,
	);
	if (!parsed.ok) return sendValidationError(res, parsed.body);
	const thread = await getThread(
		db,
		req.workspace!.workspaceId,
		req.user!.id,
		parsed.data,
	);
	if (!thread) return res.status(404).json({ error: "Not found" });
	res.json({ thread });
});
