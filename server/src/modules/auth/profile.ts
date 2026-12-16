import type { RequestHandler } from "express";
import { z } from "zod";
import { db } from "../../db/kysely.js";
import { parseWith, sendValidationError } from "../../validators/http.js";
import { displayNameSchema } from "./auth-schemas.js";

const requiredName = displayNameSchema.pipe(
	z.string().trim().min(1, "Enter a display name."),
);
export const updateProfile: RequestHandler = async (req, res) => {
	const name = parseWith(requiredName, req.body?.displayName);
	if (!name.ok) return sendValidationError(res, name.body);
	await db
		.updateTable("users")
		.set({ display_name: name.data })
		.where("id", "=", req.user!.id)
		.execute();
	res.json({ displayName: name.data });
};
