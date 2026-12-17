import { Router } from "express";
import { db } from "../../db/kysely.js";
import { requireWorkspaceMember } from "../../middleware/workspace.js";
import { parseWith, sendValidationError } from "../../validators/http.js";
import { listThreads } from "./threads-data.js";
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
