import express from "express";
import request from "supertest";
import { expect, it, vi } from "vitest";
import { createAuthRouter } from "./router.js";

const f = vi.hoisted(() => ({
	rows: [] as string[],
	where: vi.fn(),
	select: vi.fn(),
}));
vi.mock("../../auth.js", () => ({
	requireAuth(req: any, _: any, next: any) {
		req.user = { id: 7 };
		next();
	},
}));
vi.mock("./login-limiter.js", () => ({ accountLockoutMiddleware: vi.fn() }));
vi.mock("../../db/kysely.js", () => ({
	db: {
		selectFrom: (table: string) => ({
			select: (key: string) => {
				f.select(table, key);
				return {
					where: (...args: any[]) => {
						f.where(...args);
						return {
							execute: async () =>
								f.rows.map((provider_id) => ({
									provider_id,
									access_token: "hidden",
								})),
						};
					},
				};
			},
		}),
	},
}));
const app = express().use("/auth", createAuthRouter());
it.each(
	[[], ["google", "google"], ["github"], ["google", "github"]].map((rows) => ({
		rows,
	})),
)("only returns current provider flags $rows", async ({ rows }) => {
	f.rows = rows;
	const res = await request(app).get("/auth/connections?userId=9").expect(200);
	expect(res.body).toEqual({
		google: rows.includes("google"),
		github: rows.includes("github"),
	});
	expect(f.select).toHaveBeenCalledWith("ba_accounts", "provider_id");
	expect(f.where).toHaveBeenCalledWith("user_id", "=", 7);
});
