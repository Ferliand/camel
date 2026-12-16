import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { describe, it } from "vitest";
import { pool } from "../../db/pool.js";
import { settingsRouter } from "./settings.js";

describe.skipIf(!process.env.RUN_INTEGRATION)("workspace timezone", () => {
	it("persists supported zones only for admins and owners", async () => {
		const {
			rows: [{ id }],
		} = await pool.query(
			"insert into users(username,display_name,password_hash) values ($1,'Timezone','x') returning id",
			[randomUUID()],
		);
		let workspace: number | undefined;
		try {
			workspace = (
				await pool.query(
					"insert into workspaces(name,owner_user_id) values ('Timezone',$1) returning id",
					[id],
				)
			).rows[0].id;
			const app = express()
				.use(express.json())
				.use((req, _res, next) => {
					req.user = { id } as Express.Request["user"];
					next();
				})
				.use("/workspaces/:workspaceId/settings", settingsRouter);
			const path = "/workspaces/" + workspace + "/settings/timezone";
			const save = (timezone: string) =>
				request(app).patch(path).send({ timezone });
			await request(app).get(path).expect(404);
			await save("UTC").expect(404);
			await pool.query(
				"insert into workspace_members(workspace_id,user_id,role) values ($1,$2,'owner')",
				[workspace, id],
			);
			await request(app).get(path).expect(200, { timezone: "UTC" });
			await save("Asia/Jakarta").expect(200);
			await save("Unknown/Place").expect(400);
			await save("+05:00").expect(400);
			await request(app).get(path).expect(200, { timezone: "Asia/Jakarta" });
			const role = (role: string) =>
				pool.query(
					"update workspace_members set role=$1 where workspace_id=$2",
					[role, workspace],
				);
			await role("admin");
			await save("America/New_York").expect(200);
			await role("member");
			await save("UTC").expect(403);
			await request(app)
				.get(path)
				.expect(200, { timezone: "America/New_York" });
		} finally {
			if (workspace)
				await pool.query("delete from workspaces where id=$1", [workspace]);
			await pool.query("delete from users where id=$1", [id]);
		}
	});
});
