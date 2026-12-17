import { createHash } from "node:crypto";
import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { expect, it, vi } from "vitest";
import { registerAccountRoutes } from "./account-routes.js";

const f = vi.hoisted(() => {
	const rows = [
		"current-secret",
		"other-secret",
		"foreign-secret",
		"past-secret",
	].map((token, i) => ({
		token,
		user_id: i === 2 ? 2 : 1,
		created_at: new Date(),
		expires_at: new Date(Date.now() + (i === 3 ? -1 : 1) * 3600000),
	}));
	const cleared = vi.fn();
	function query(table: string) {
		let selected = [...rows];
		const q: any = {
			select: () => q,
			innerJoin: () => q,
			orderBy: () => q,
			where(key: string, op: string, value: any) {
				const col = key.replace("s.", "");
				selected = selected.filter((r: any) =>
					op === ">"
						? r[col] > new Date()
						: op === "!="
							? r[col] !== value
							: r[col] === value,
				);
				return q;
			},
			execute: async () => {
				if (table === "ba_sessions") cleared();
				return selected;
			},
			executeTakeFirst: async () =>
				selected[0] && {
					id: selected[0].user_id,
					username: "demo",
					display_name: "Demo",
					email_verified: true,
				},
			executeTakeFirstOrThrow: async () => {
				for (const row of selected) rows.splice(rows.indexOf(row), 1);
				return { numDeletedRows: BigInt(selected.length) };
			},
		};
		return q;
	}
	const db: any = {
		selectFrom: query,
		deleteFrom: query,
		transaction: () => ({ execute: (fn: any) => fn(db) }),
	};
	return { db, cleared };
});
vi.mock("../../db/kysely.js", () => ({ db: f.db }));
const app = express().use(cookieParser());
registerAccountRoutes(app);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const list = (s: string) =>
	request(app)
		.get("/sessions")
		.set("Cookie", "camel_session=" + s);
const revoke = (s: string) =>
	request(app)
		.delete("/sessions/" + hash(s))
		.set("Cookie", "camel_session=current-secret");
it("scopes active sessions and invalidates only the selected cookie", async () => {
	const { body } = await list("current-secret").expect(200);
	expect(body.sessions).toHaveLength(2);
	expect(JSON.stringify(body)).not.toContain("secret");
	expect(body.sessions.find((s: any) => s.current).id).toBe(
		hash("current-secret"),
	);
	for (const token of ["current-secret", "foreign-secret", "past-secret"])
		await revoke(token).expect(404);
	expect(f.cleared).not.toHaveBeenCalled();
	await revoke("other-secret").expect(200);
	expect(f.cleared).toHaveBeenCalledOnce();
	await list("other-secret").expect(401);
	await list("current-secret").expect(200);
	await list("foreign-secret").expect(200);
});
