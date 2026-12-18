// #349 C1 (AC2): Messages threads query against a real database.
// Run: RUN_INTEGRATION=1 npm run test --workspace=server -- src/modules/messages
import "dotenv/config";
import express from "express";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
	type CollabFixture,
	dropCollabWorkspaces,
	insertCard,
	setupCollabFixture,
} from "../../db/collab-fixture.test-support.js";
import { db } from "../../db/kysely.js";
import { pool } from "../../db/pool.js";
import { notificationsRouter } from "../notifications/index.js";
import { getThread, listThreads } from "./threads-data.js";

const BASE = 2410;
const LEO = BASE * 10 + 5;
const GONE = BASE * 10 + 6;

let fx: CollabFixture;

async function upsertUser(id: number, username: string, displayName: string) {
	await pool.query(
		`INSERT INTO users (id, username, display_name, password_hash)
     VALUES ($1, $2, $3, 'hashed') ON CONFLICT (id) DO NOTHING`,
		[id, username, displayName],
	);
}

async function comment(cardId: number, authorId: number, body: string) {
	const { rows } = await pool.query(
		`INSERT INTO card_comments (card_id, workspace_id, author_id, body)
     VALUES ($1, $2, $3, $4) RETURNING id`,
		[cardId, fx.workspaceId, authorId, body],
	);
	return rows[0].id as number;
}

async function notify(
	cardId: number,
	userId: number,
	type: string,
	opts: { read?: boolean; sourceDeleted?: boolean; workspaceId?: number } = {},
) {
	await pool.query(
		`INSERT INTO notifications (user_id, workspace_id, type, title, card_id, read_at, source_deleted)
     VALUES ($1, $2, $3, 't', $4, $5, $6)`,
		[
			userId,
			opts.workspaceId ?? fx.workspaceId,
			type,
			cardId,
			opts.read ? new Date() : null,
			opts.sourceDeleted ?? false,
		],
	);
}

const list = (
	userId: number,
	limit = 30,
	cursor?: number,
	filter: "all" | "mentions" | "unread" = "all",
) => listThreads(db, fx.workspaceId, userId, { limit, cursor, filter });

beforeEach(async () => {
	fx = await setupCollabFixture(BASE);
	await upsertUser(LEO, `leo${BASE}`, "Leo");
	await pool.query(
		`INSERT INTO workspace_members (workspace_id, user_id, role)
     VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
		[fx.workspaceId, LEO],
	);
});

afterAll(async () => {
	if (!process.env.RUN_INTEGRATION) return;
	await pool.query("DELETE FROM workspace_members WHERE user_id = $1", [LEO]);
	await dropCollabWorkspaces(BASE);
	await pool.query("DELETE FROM users WHERE id = ANY($1)", [[LEO, GONE]]);
});

describe.skipIf(!process.env.RUN_INTEGRATION)("messages threads", () => {
	it("filters mentions and unread before paginating interleaved threads", async () => {
		const olderMention = await insertCard(
			fx.workspaceId,
			fx.columnId,
			"Older mention",
		);
		const middle = await insertCard(
			fx.workspaceId,
			fx.columnId,
			"Middle unfiltered",
		);
		const newerMention = await insertCard(
			fx.workspaceId,
			fx.columnId,
			"Newer mention",
		);
		const unreadOnly = await insertCard(
			fx.workspaceId,
			fx.columnId,
			"Unread only",
		);
		await comment(olderMention, LEO, "older");
		await comment(middle, LEO, "middle");
		await comment(newerMention, LEO, "newer");
		await comment(unreadOnly, LEO, "unread");
		await notify(olderMention, fx.member.id, "mentioned", { read: true });
		await notify(newerMention, fx.member.id, "mentioned", { read: true });
		await notify(unreadOnly, fx.member.id, "commented");
		const mentionPage = await list(fx.member.id, 1, undefined, "mentions");
		expect(mentionPage.threads.map((thread) => thread.cardId)).toEqual([
			newerMention,
		]);
		expect(mentionPage.nextCursor).toBeTruthy();
		const mentionNext = await list(
			fx.member.id,
			1,
			mentionPage.nextCursor!,
			"mentions",
		);
		expect(mentionNext.threads.map((thread) => thread.cardId)).toEqual([
			olderMention,
		]);
		expect(mentionNext.nextCursor).toBeNull();
		const unread = await list(fx.member.id, 10, undefined, "unread");
		expect(unread.threads.map((thread) => thread.cardId)).toEqual([unreadOnly]);
	});
	it("lists only live board cards with comments, newest conversation first", async () => {
		const older = await insertCard(fx.workspaceId, fx.columnId, "Older");
		const newer = await insertCard(fx.workspaceId, fx.columnId, "Newer");
		await insertCard(fx.workspaceId, fx.columnId, "Silent");
		const tracker = await insertCard(fx.workspaceId, null, "Tracker item");
		const deleted = await insertCard(fx.workspaceId, fx.columnId, "Deleted");
		await pool.query("UPDATE cards SET deleted_at = now() WHERE id = $1", [
			deleted,
		]);
		await pool.query("UPDATE cards SET key_number = 42 WHERE id = $1", [newer]);

		await comment(older, LEO, "first");
		await comment(newer, LEO, "hello\n\nthere");
		await comment(tracker, LEO, "hidden");
		await comment(deleted, LEO, "hidden");
		const lastOlder = await comment(older, fx.member.id, "latest on older");

		const page = await list(fx.member.id);
		expect(page.nextCursor).toBeNull();
		expect(page.threads.map((t) => t.title)).toEqual(["Older", "Newer"]);
		expect(page.threads[0]).toEqual({
			cardId: older,
			key: null,
			title: "Older",
			status: expect.any(String),
			commentCount: 2,
			unread: false,
			mentioned: false,
			lastComment: {
				id: lastOlder,
				excerpt: "latest on older",
				createdAt: expect.any(String),
				author: {
					id: fx.member.id,
					username: fx.member.username,
					displayName: fx.member.displayName,
				},
			},
		});
		expect(page.threads[1]!.key).toBe("CW-42");
		expect(page.threads[1]!.lastComment.excerpt).toBe("hello there");
	});

	it("gets a board thread and excludes tracker, silent and foreign cards", async () => {
		const found = await insertCard(fx.workspaceId, fx.columnId, "Found");
		const tracker = await insertCard(fx.workspaceId, null, "Tracker");
		const silent = await insertCard(fx.workspaceId, fx.columnId, "Silent");
		const foreign = await insertCard(
			fx.foreignWorkspaceId,
			fx.foreignColumnId,
			"Foreign",
		);
		await comment(found, LEO, "hello");
		await comment(tracker, LEO, "hidden tracker comment");
		await pool.query(
			`INSERT INTO card_comments (card_id, workspace_id, author_id, body)
			 VALUES ($1, $2, $3, 'foreign comment')`,
			[foreign, fx.foreignWorkspaceId, fx.outsider.id],
		);

		expect(
			(await getThread(db, fx.workspaceId, fx.member.id, found))?.title,
		).toBe("Found");
		for (const cardId of [tracker, silent, foreign])
			expect(
				await getThread(db, fx.workspaceId, fx.member.id, cardId),
			).toBeNull();
	});

	it("takes status from the status vocabulary", async () => {
		const cardId = await insertCard(fx.workspaceId, fx.columnId, "Status");
		await comment(cardId, LEO, "hi");
		const { rows } = await pool.query(
			"SELECT name FROM tracker_vocabularies WHERE id = $1",
			[fx.statusId],
		);
		const [thread] = (await list(fx.member.id)).threads;
		expect(thread!.status).toBe(rows[0].name);
	});

	it("excludes other workspaces' cards and notifications", async () => {
		const foreign = await insertCard(
			fx.foreignWorkspaceId,
			fx.foreignColumnId,
			"Foreign",
		);
		await pool.query(
			`INSERT INTO card_comments (card_id, workspace_id, author_id, body)
       VALUES ($1, $2, $3, 'x')`,
			[foreign, fx.foreignWorkspaceId, fx.outsider.id],
		);
		const own = await insertCard(fx.workspaceId, fx.columnId, "Own");
		await comment(own, LEO, "hi");
		await notify(own, fx.member.id, "mentioned", {
			workspaceId: fx.foreignWorkspaceId,
		});
		const page = await list(fx.member.id);
		expect(page.threads.map((t) => t.title)).toEqual(["Own"]);
		expect(page.threads[0]).toMatchObject({ unread: false, mentioned: false });
	});

	it("excludes a deleted mention from the bell count and message filters", async () => {
		const cardId = await insertCard(fx.workspaceId, fx.columnId, "Discussion");
		const userId = fx.member.id;
		await comment(cardId, LEO, "Remaining comment");
		await notify(cardId, userId, "mentioned", { sourceDeleted: true });

		expect((await list(userId)).threads).toMatchObject([
			{ cardId, unread: false, mentioned: false },
		]);
		for (const filter of ["unread", "mentions"] as const) {
			expect((await list(userId, 30, undefined, filter)).threads).toEqual([]);
		}

		const app = express();
		app.use((req, _res, next) => {
			req.user = { id: userId } as express.Request["user"];
			next();
		});
		app.use("/api/workspaces/:workspaceId/notifications", notificationsRouter);
		const { body } = await request(app)
			.get(`/api/workspaces/${fx.workspaceId}/notifications`)
			.expect(200);
		expect(body.notifications).toMatchObject([
			{ cardId, sourceDeleted: true, readAt: null },
		]);
		expect(body.unreadCount).toBe(0);
	});

	it("derives unread and mentioned per viewer", async () => {
		const mention = await insertCard(fx.workspaceId, fx.columnId, "Mention");
		const reply = await insertCard(fx.workspaceId, fx.columnId, "Reply");
		const read = await insertCard(fx.workspaceId, fx.columnId, "Read");
		const stale = await insertCard(fx.workspaceId, fx.columnId, "Stale");
		for (const id of [mention, reply, read, stale]) await comment(id, LEO, "x");
		await notify(mention, fx.member.id, "mentioned");
		await notify(reply, fx.member.id, "replied");
		await notify(read, fx.member.id, "mentioned", { read: true });
		await notify(stale, fx.member.id, "mentioned", { sourceDeleted: true });
		await notify(reply, LEO, "mentioned");
		await notify(stale, fx.member.id, "due_soon");

		const byTitle = Object.fromEntries(
			(await list(fx.member.id)).threads.map((t) => [
				t.title,
				{ unread: t.unread, mentioned: t.mentioned },
			]),
		);
		expect(byTitle).toEqual({
			Mention: { unread: true, mentioned: true },
			Reply: { unread: true, mentioned: false },
			Read: { unread: false, mentioned: true },
			Stale: { unread: false, mentioned: false },
		});
		const leo = (await list(LEO)).threads.find((t) => t.title === "Reply");
		expect(leo).toMatchObject({ unread: true, mentioned: true });
	});

	it("returns a null author when the commenter's account is deleted", async () => {
		await upsertUser(GONE, `gone${BASE}`, "Gone");
		const cardId = await insertCard(fx.workspaceId, fx.columnId, "Orphan");
		await comment(cardId, GONE, "bye");
		await pool.query("DELETE FROM users WHERE id = $1", [GONE]);
		const [thread] = (await list(fx.member.id)).threads;
		expect(thread!.lastComment.author).toBeNull();
	});

	it("pages by latest comment id with a null cursor on the last page", async () => {
		const ids: number[] = [];
		for (const title of ["A", "B", "C"]) {
			const cardId = await insertCard(fx.workspaceId, fx.columnId, title);
			await comment(cardId, LEO, title);
			ids.push(cardId);
		}
		const first = await list(fx.member.id, 2);
		expect(first.threads.map((t) => t.title)).toEqual(["C", "B"]);
		expect(first.nextCursor).toBe(first.threads[1]!.lastComment.id);

		const second = await list(fx.member.id, 2, first.nextCursor!);
		expect(second.threads.map((t) => t.title)).toEqual(["A"]);
		expect(second.nextCursor).toBeNull();

		const exact = await list(fx.member.id, 3);
		expect(exact.threads).toHaveLength(3);
		expect(exact.nextCursor).toBeNull();
	});
});
