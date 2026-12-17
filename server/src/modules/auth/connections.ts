import type { RequestHandler } from "express";
import { db } from "../../db/kysely.js";
export const listConnections: RequestHandler = async (req, res) => {
	const rows = await db
		.selectFrom("ba_accounts")
		.select("provider_id")
		.where("user_id", "=", req.user!.id)
		.execute();
	const linked = new Set(rows.map((row) => row.provider_id));
	res
		.set("Cache-Control", "no-store")
		.json({ google: linked.has("google"), github: linked.has("github") });
};
