import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { securityHeaders } from "../../middleware/security-headers.js";

const { mockConfig } = vi.hoisted(() => ({
	mockConfig: {
		LOFI_PLAYLIST_URL: undefined as string | undefined,
		NODE_ENV: "production",
		FOCUS_MODE_ENABLED: "false" as string,
	},
}));

vi.mock("../../config.js", () => ({ config: mockConfig }));

vi.mock("../../auth.js", () => ({
	requireAuth: (
		req: express.Request & { user?: unknown },
		res: express.Response,
		next: () => void,
	) => {
		if (!req.user) {
			return res.status(401).json({ error: "authentication required" });
		}
		next();
	},
}));

import { focusConfigRouter } from "./focus-config.js";

function createApp(opts?: { authenticated?: boolean }) {
	const app = express();
	app.use(securityHeaders());
	if (opts?.authenticated !== false) {
		app.use((req, _res, next) => {
			req.user = { id: 1, username: "alice", emailVerified: true };
			next();
		});
	}
	app.use(focusConfigRouter);
	return app;
}

describe("GET /focus/config", () => {
	beforeEach(() => {
		mockConfig.LOFI_PLAYLIST_URL = undefined;
		mockConfig.FOCUS_MODE_ENABLED = "false";
	});

	it.each([
		undefined,
		"",
	])("uses the default playlist for %j when enabled", async (value) => {
		mockConfig.LOFI_PLAYLIST_URL = value;
		mockConfig.FOCUS_MODE_ENABLED = "true";

		const res = await request(createApp()).get("/focus/config");

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			playlistUrl: "https://lofi.rfxlamia.xyz/playlist.json",
			enabled: true,
		});
	});

	it("returns enabled:false when FOCUS_MODE_ENABLED=false", async () => {
		mockConfig.FOCUS_MODE_ENABLED = "false";

		const res = await request(createApp()).get("/focus/config");

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			playlistUrl: "https://lofi.rfxlamia.xyz/playlist.json",
			enabled: false,
		});
	});

	it("returns 401 when unauthenticated", async () => {
		const res = await request(createApp({ authenticated: false })).get(
			"/focus/config",
		);

		expect(res.status).toBe(401);
	});
});

it.each([
	"http://a.com",
	"bad",
	"https://u:p@a.com",
	"https://a.r2.dev.",
	"https://a.r2.dev",
	"https://*.example.org",
	"https://a;bad.org",
])("ignores invalid playlist %s", async (value) => {
	mockConfig.LOFI_PLAYLIST_URL = value;
	const res = await request(createApp()).get("/focus/config");
	expect(res.body.playlistUrl).toBeNull();
	for (const directive of ["media-src", "connect-src"])
		expect(res.headers["content-security-policy"]).toContain(
			directive + " 'self';",
		);
});
it("shares the configured origin with the CSP", async () => {
	mockConfig.LOFI_PLAYLIST_URL = "https://media.example:8443/list.json";
	const res = await request(createApp()).get("/focus/config");
	expect(res.body.playlistUrl).toBe(mockConfig.LOFI_PLAYLIST_URL);
	for (const directive of ["media-src", "connect-src"])
		expect(res.headers["content-security-policy"]).toContain(
			directive + " 'self' https://media.example:8443;",
		);
});
