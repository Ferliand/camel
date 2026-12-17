import { describe, expect, it } from "vitest";
import type { MessageThread } from "./messagesTypes";
import {
	appendPage,
	mergePage,
	upsertThread,
	visibleThreads,
} from "./threadListMerge";

const row = (cardId: number, id: number, unread = false): MessageThread => ({
	cardId,
	key: null,
	title: `Task ${cardId}`,
	status: null,
	commentCount: 1,
	unread,
	mentioned: false,
	lastComment: { id, excerpt: "Hi", createdAt: "2026-12-01", author: null },
});

describe("thread list merging", () => {
	it("sorts, deduplicates, and keeps existing rows on page ties", () => {
		const result = mergePage([row(1, 5)], [row(1, 5, true), row(2, 9)]);
		expect(result.map((item) => item.cardId)).toEqual([2, 1]);
		expect(result[1]?.unread).toBe(false);
	});
	it("keeps server page rows even when their flags do not match the filter", () => {
		expect(mergePage([], [row(2, 2)])).toHaveLength(1);
	});
	it("appends unseen rows in page order and replaces newer rows in place", () => {
		const result = appendPage(
			[row(1, 5), row(2, 8)],
			[row(3, 7), row(1, 6), row(4, 9)],
		);
		expect(result.map((item) => [item.cardId, item.lastComment.id])).toEqual([
			[1, 6],
			[2, 8],
			[3, 7],
			[4, 9],
		]);
	});
	it("upserts equal ids but ignores older rows", () => {
		const result = upsertThread([row(1, 5)], row(1, 5, true), "all");
		expect(result[0]?.unread).toBe(true);
		expect(upsertThread(result, row(1, 4), "all")).toBe(result);
	});
	it("shows only unread rows and the open conversation in Unread", () => {
		const rows = [row(1, 3), row(2, 2, true), row(3, 1)];
		const ids = (openCardId: number | null) =>
			visibleThreads(rows, "unread", openCardId).map((item) => item.cardId);
		expect(ids(null)).toEqual([2]);
		expect(ids(3)).toEqual([2, 3]);
	});
	it.each([
		"all",
		"mentions",
	] as const)("leaves the %s list as loaded", (filter) => {
		const rows = [row(1, 3), row(2, 2, true)];
		expect(visibleThreads(rows, filter, null)).toEqual(rows);
	});
	it("filters new rows while retaining listed rows", () => {
		expect(upsertThread([], row(2, 2), "unread")).toEqual([]);
		expect(upsertThread([row(1, 1, true)], row(1, 2), "unread")).toHaveLength(
			1,
		);
	});
});
