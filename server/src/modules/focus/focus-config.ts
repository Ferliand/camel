import { Router } from "express";
import { requireAuth } from "../../auth.js";
import { config } from "../../config.js";
import { playlistUrl } from "../../lib/playlist-url.js";

export const focusConfigRouter = Router();

focusConfigRouter.get("/focus/config", requireAuth, (_req, res) => {
	res.json({
		playlistUrl: playlistUrl()?.href ?? null,
		enabled: config.FOCUS_MODE_ENABLED === "true",
	});
});
