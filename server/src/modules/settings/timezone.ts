import type { RequestHandler } from "express";
import { sql } from "kysely";
import { z } from "zod";
import { db } from "../../db/kysely.js";
import { parseWith, sendValidationError } from "../../validators/http.js";
import { checkCanEditSettings, getMemberRole } from "./settings-repo.js";
import { parseWorkspaceId } from "./settings-schemas.js";

const invalid = "Choose a valid IANA timezone.";
const zone = z
	.string()
	.trim()
	.max(100)
	.regex(/^[A-Za-z][A-Za-z0-9_+./-]*$/, invalid)
	.refine((value) => {
		try {
			new Intl.DateTimeFormat("en", { timeZone: value });
			return true;
		} catch {
			return false;
		}
	}, invalid);
export const timezoneSettings: RequestHandler = async (req, res) => {
	const workspace = parseWorkspaceId(req.params);
	if (!workspace.ok) return sendValidationError(res, workspace.body);
	const id = workspace.data;
	const role = await getMemberRole(id, req.user!.id);
	if (!role) return res.status(404).json({ error: "Not found" });
	if (req.method !== "PATCH") {
		const row = await db
			.selectFrom("workspace_settings")
			.select("timezone")
			.where("workspace_id", "=", id)
			.executeTakeFirst();
		return res.json({ timezone: row?.timezone ?? "UTC" });
	}
	const allowed = checkCanEditSettings(role);
	if (!allowed.allowed)
		return res.status(allowed.status).json({ error: allowed.error });
	const parsed = parseWith(zone, req.body?.timezone);
	if (!parsed.ok) return sendValidationError(res, parsed.body);
	const timezone = parsed.data;
	const match = await sql<{
		name: string;
	}>`select name from pg_timezone_names where name=${timezone}`.execute(db);
	if (!match.rows.length) return sendValidationError(res, { error: invalid });
	await db
		.insertInto("workspace_settings")
		.values({ workspace_id: id, timezone })
		.onConflict((oc) => oc.column("workspace_id").doUpdateSet({ timezone }))
		.execute();
	res.json({ timezone });
};
