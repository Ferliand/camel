import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { sql } from "kysely";
import { z } from "zod";
import { SESSION_COOKIE } from "../../auth.js";
import { db } from "../../db/kysely.js";
import { parseWith, sendValidationError } from "../../validators/http.js";

function sessionId(token: string) {
	return createHash("sha256").update(token).digest("hex");
}
function active(userId: number) {
	return db
		.selectFrom("sessions")
		.select(["token", "created_at", "expires_at"])
		.where("user_id", "=", userId)
		.where("expires_at", ">", sql<Date>`now()`)
		.orderBy("created_at", "desc")
		.execute();
}
export const listSessions: RequestHandler = async (req, res) => {
	const rows = await active(req.user!.id);
	res.set("Cache-Control", "no-store").json({
		sessions: rows.map((row) => ({
			id: sessionId(row.token),
			current: row.token === req.cookies[SESSION_COOKIE],
			createdAt: row.created_at,
			expiresAt: row.expires_at,
		})),
	});
};
export const revokeSession: RequestHandler = async (req, res) => {
	const parsed = parseWith(z.string().regex(/^[a-f0-9]{64}$/), req.params.id);
	if (!parsed.ok) return sendValidationError(res, parsed.body);
	const userId = req.user!.id;
	const current = req.cookies[SESSION_COOKIE] as string;
	const target = (await active(userId)).find(
		(row) => row.token !== current && sessionId(row.token) === parsed.data,
	);
	const removed =
		target &&
		(await db.transaction().execute(async (trx) => {
			const result = await trx
				.deleteFrom("sessions")
				.where("user_id", "=", userId)
				.where("token", "=", target.token)
				.where("token", "!=", current)
				.where("expires_at", ">", sql<Date>`now()`)
				.executeTakeFirstOrThrow();
			if (!result.numDeletedRows) return false;
			// Bridge cookies have no per-device mapping and must not restore a revoked session.
			await trx
				.deleteFrom("ba_sessions")
				.where("user_id", "=", userId)
				.execute();
			return true;
		}));
	if (!removed) return res.status(404).json({ error: "Session not found." });
	res.json({ ok: true });
};
