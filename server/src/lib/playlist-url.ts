import { config } from "../config.js";

export function playlistUrl(): URL | null {
	const raw =
		config.LOFI_PLAYLIST_URL ?? "https://lofi.rfxlamia.xyz/playlist.json";
	if (!URL.canParse(raw)) return null;
	const url = new URL(raw);
	if (
		url.protocol !== "https:" ||
		url.username ||
		url.password ||
		!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(url.hostname) ||
		(config.NODE_ENV === "production" && /(^|\.)r2\.dev$/.test(url.hostname))
	)
		return null;
	return url;
}
