import express from "express";
import request from "supertest";
import { expect, it, vi } from "vitest";
import { createAuthRouter } from "./router.js";

const state = vi.hoisted(() => ({ name: "Old", where: vi.fn() }));
vi.mock("../../auth.js", () => ({
	requireAuth(req: any, _res: any, next: any) {
		req.user = { id: 7, displayName: state.name };
		next();
	},
}));
vi.mock("../../db/kysely.js", () => ({
	db: {
		updateTable: (table: string) => ({
			set: ({ display_name }: any) => ({
				where: (...args: any[]) => ({
					execute: async () => {
						state.where(table, ...args);
						state.name = display_name;
					},
				}),
			}),
		}),
	},
}));
vi.mock("./login-limiter.js", () => ({
	accountLockoutMiddleware: (_req: any, _res: any, next: any) => next(),
}));
const app = express().use(express.json()).use("/auth", createAuthRouter());
it("rejects blank names", async () => {
	await request(app)
		.patch("/auth/profile")
		.send({ displayName: "   " })
		.expect(400);
	expect(state.where).not.toHaveBeenCalled();
});
it("persists the trimmed name for the session user only", async () => {
	await request(app)
		.patch("/auth/profile")
		.send({ id: 2, displayName: " Ada " })
		.expect(200);
	expect(state.where).toHaveBeenCalledWith("users", "id", "=", 7);
	expect((await request(app).get("/auth/me")).body.user.displayName).toBe(
		"Ada",
	);
});
