import type { RequestHandler } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { db } from "../../db/kysely.js";
import { parseWith, sendValidationError } from "../../validators/http.js";
import { beginLink, canRemove, type Provider } from "./linking.js";

const provider = z.enum(["google", "github"]);
function enabled(p: Provider) {
	return (
		config.OAUTH_ENABLED === "true" &&
		Boolean(
			p === "google"
				? config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET
				: config.GITHUB_CLIENT_ID && config.GITHUB_CLIENT_SECRET,
		)
	);
}
export const connectAccount: RequestHandler = async (req, res) => {
	const parsed = parseWith(provider, req.params.provider);
	if (!parsed.ok) return sendValidationError(res, parsed.body);
	if (!enabled(parsed.data))
		return res
			.status(409)
			.json({ error: "This sign-in provider is unavailable." });
	if (!req.user!.emailVerified || !req.user!.email)
		return res.status(403).json({ error: "Verify your email first." });
	try {
		const { auth } = await import("./oauth-bridge.js");
		const { url, cookies } = await beginLink(
			auth,
			req.user!.id,
			parsed.data,
			new URL(config.CLIENT_URL).origin,
		);
		res
			.set("Set-Cookie", cookies)
			.set("Cache-Control", "no-store")
			.json({ url });
	} catch {
		res.status(502).json({ error: "Could not start account linking." });
	}
};
export const disconnectAccount: RequestHandler = async (req, res) => {
	const parsed = parseWith(provider, req.params.provider);
	if (!parsed.ok) return sendValidationError(res, parsed.body);
	const id = req.user!.id;
	const removed = await db.transaction().execute(async (trx) => {
		const user = await trx
			.selectFrom("users")
			.select(["username", "password_hash"])
			.where("id", "=", id)
			.forUpdate()
			.executeTakeFirstOrThrow();
		const accounts = await trx
			.selectFrom("ba_accounts")
			.select("provider_id")
			.where("user_id", "=", id)
			.execute();
		if (
			!canRemove(
				Boolean(user.username && user.password_hash),
				accounts.map((a) => a.provider_id),
				parsed.data,
				enabled,
			)
		)
			return false;
		await trx
			.deleteFrom("ba_accounts")
			.where("user_id", "=", id)
			.where("provider_id", "=", parsed.data)
			.execute();
		await trx.deleteFrom("ba_sessions").where("user_id", "=", id).execute();
		return true;
	});
	if (!removed)
		return res.status(409).json({
			error: "Set a password or connect another sign-in method first.",
		});
	res.json({ ok: true });
};
