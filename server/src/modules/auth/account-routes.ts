import type { Request, Router } from "express";
import { requireAuth, SESSION_COOKIE } from "../../auth.js";
import { db } from "../../db/kysely.js";
import { connectAccount, disconnectAccount } from "./connection-actions.js";
import { listConnections } from "./connections.js";
import { updateProfile } from "./profile.js";
import { listSessions, revokeSession } from "./sessions.js";
/**
 * Delete the session presented on the request. Used when change-password hits
 * the per-user lockout: the cookie that was guessing the current password
 * loses access instead of being able to keep trying against the lockout window.
 */
export async function killPresentedSession(
	req: Request,
	userId: number,
): Promise<void> {
	const presented = req.cookies?.[SESSION_COOKIE];
	if (!presented) return;
	await db
		.deleteFrom("sessions")
		.where("user_id", "=", userId)
		.where("token", "=", presented)
		.execute();
}

export function registerAccountRoutes(auth: Router) {
	auth.post("/connections/:provider", requireAuth, connectAccount);
	auth.delete("/connections/:provider", requireAuth, disconnectAccount);
	auth.get("/sessions", requireAuth, listSessions);
	auth.delete("/sessions/:id", requireAuth, revokeSession);
	auth.get("/connections", requireAuth, listConnections);
	auth.patch("/profile", requireAuth, updateProfile);
	auth.get("/me", requireAuth, (req, res) => {
		res.json({ user: req.user });
	});
}
