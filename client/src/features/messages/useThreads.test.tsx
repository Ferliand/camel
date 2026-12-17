import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useThreads } from "./useThreads";

const listMessageThreads = vi.fn();
vi.mock("../../api", () => ({
	api: {
		listMessageThreads: (...args: unknown[]) => listMessageThreads(...args),
	},
}));

const thread = (cardId: number) => ({
	cardId,
	key: null,
	title: `Task ${cardId}`,
	status: null,
	commentCount: 1,
	unread: false,
	mentioned: false,
	lastComment: {
		id: cardId,
		excerpt: "Hi",
		createdAt: "2026-12-01T00:00:00Z",
		author: null,
	},
});
const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

beforeEach(() => listMessageThreads.mockReset());

describe("useThreads", () => {
	it("starts loading immediately and loads the first page", async () => {
		const first = deferred<{
			threads: ReturnType<typeof thread>[];
			nextCursor: number | null;
		}>();
		listMessageThreads.mockReturnValue(first.promise);
		const { result } = renderHook(() => useThreads(1));
		expect(result.current.loading).toBe(true);
		await act(async () =>
			first.resolve({ threads: [thread(1)], nextCursor: null }),
		);
		await waitFor(() => expect(result.current.threads).toHaveLength(1));
		expect(result.current.loading).toBe(false);
	});

	it("keeps a card read when its first page arrives after markRead", async () => {
		const first = deferred<{
			threads: ReturnType<typeof thread>[];
			nextCursor: number | null;
		}>();
		listMessageThreads.mockReturnValue(first.promise);
		const { result } = renderHook(() => useThreads(1));
		act(() => result.current.markRead(7, 20));
		await act(async () =>
			first.resolve({
				threads: [
					{
						...thread(7),
						unread: true,
						lastComment: { ...thread(7).lastComment, id: 20 },
					},
				],
				nextCursor: null,
			}),
		);
		expect(result.current.threads[0]?.unread).toBe(false);
	});

	it("does not mark a newer comment read when loading a later page", async () => {
		listMessageThreads
			.mockResolvedValueOnce({ threads: [thread(1)], nextCursor: 8 })
			.mockResolvedValueOnce({
				threads: [
					{
						...thread(7),
						unread: true,
						lastComment: { ...thread(7).lastComment, id: 21 },
					},
				],
				nextCursor: null,
			});
		const { result } = renderHook(() => useThreads(1));
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		act(() => result.current.markRead(7, 20));
		await act(() => result.current.loadMore());
		expect(result.current.threads.find((row) => row.cardId === 7)?.unread).toBe(
			true,
		);
	});

	it("appends later rows and deduplicates by card id", async () => {
		listMessageThreads
			.mockResolvedValueOnce({ threads: [thread(1)], nextCursor: 20 })
			.mockResolvedValueOnce({
				threads: [thread(1), thread(2)],
				nextCursor: null,
			});
		const { result } = renderHook(() => useThreads(1));
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		await act(() => result.current.loadMore());
		expect(result.current.threads.map((row) => row.cardId)).toEqual([1, 2]);
	});

	it("clears old rows and discards an in-flight first page on workspace switch", async () => {
		const stale = deferred<{
			threads: ReturnType<typeof thread>[];
			nextCursor: number | null;
		}>();
		listMessageThreads
			.mockReturnValueOnce(stale.promise)
			.mockResolvedValueOnce({ threads: [thread(2)], nextCursor: null });
		const { result, rerender } = renderHook(({ id }) => useThreads(id), {
			initialProps: { id: 1 as number | null },
		});
		rerender({ id: 2 });
		await waitFor(() =>
			expect(result.current.threads.map((row) => row.cardId)).toEqual([2]),
		);
		await act(async () =>
			stale.resolve({ threads: [thread(1)], nextCursor: null }),
		);
		expect(result.current.threads.map((row) => row.cardId)).toEqual([2]);
	});

	it("discards an in-flight loadMore on workspace switch", async () => {
		const more = deferred<{
			threads: ReturnType<typeof thread>[];
			nextCursor: number | null;
		}>();
		listMessageThreads
			.mockReturnValueOnce(
				Promise.resolve({ threads: [thread(1)], nextCursor: 9 }),
			)
			.mockReturnValueOnce(more.promise)
			.mockResolvedValueOnce({ threads: [thread(3)], nextCursor: null });
		const { result, rerender } = renderHook(({ id }) => useThreads(id), {
			initialProps: { id: 1 as number | null },
		});
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		let load!: Promise<void>;
		act(() => {
			load = result.current.loadMore();
		});
		rerender({ id: 2 });
		await waitFor(() =>
			expect(result.current.threads.map((row) => row.cardId)).toEqual([3]),
		);
		await act(async () => {
			more.resolve({ threads: [thread(2)], nextCursor: null });
			await load;
		});
		expect(result.current.threads.map((row) => row.cardId)).toEqual([3]);
	});

	it("retries after a first-page error", async () => {
		listMessageThreads
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValueOnce({ threads: [thread(4)], nextCursor: null });
		const { result } = renderHook(() => useThreads(1));
		await waitFor(() => expect(result.current.error).toBe(true));
		act(() => result.current.retry());
		await waitFor(() =>
			expect(result.current.threads.map((row) => row.cardId)).toEqual([4]),
		);
	});
	it("requests the filtered first and later pages and discards pending work on filter change", async () => {
		const stale = deferred<{
			threads: ReturnType<typeof thread>[];
			nextCursor: number | null;
		}>();
		listMessageThreads
			.mockReturnValueOnce(stale.promise)
			.mockResolvedValueOnce({ threads: [thread(2)], nextCursor: 8 });
		const { result, rerender } = renderHook(
			({ filter }) => useThreads(1, filter),
			{ initialProps: { filter: "all" as "all" | "mentions" | "unread" } },
		);
		rerender({ filter: "mentions" });
		await waitFor(() =>
			expect(result.current.threads.map((row) => row.cardId)).toEqual([2]),
		);
		await act(async () =>
			stale.resolve({ threads: [thread(1)], nextCursor: null }),
		);
		expect(result.current.threads.map((row) => row.cardId)).toEqual([2]);
		expect(listMessageThreads).toHaveBeenNthCalledWith(1, 1, { filter: "all" });
		expect(listMessageThreads).toHaveBeenNthCalledWith(2, 1, {
			filter: "mentions",
		});
	});
	it("discards a pending loadMore after a filter change", async () => {
		const more = deferred<{
			threads: ReturnType<typeof thread>[];
			nextCursor: number | null;
		}>();
		listMessageThreads
			.mockResolvedValueOnce({ threads: [thread(1)], nextCursor: 9 })
			.mockReturnValueOnce(more.promise)
			.mockResolvedValueOnce({ threads: [thread(3)], nextCursor: null });
		const { result, rerender } = renderHook(
			({ filter }) => useThreads(1, filter),
			{ initialProps: { filter: "all" as "all" | "mentions" | "unread" } },
		);
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		let load!: Promise<void>;
		act(() => {
			load = result.current.loadMore();
		});
		rerender({ filter: "unread" });
		await waitFor(() =>
			expect(result.current.threads.map((row) => row.cardId)).toEqual([3]),
		);
		await act(async () => {
			more.resolve({ threads: [thread(2)], nextCursor: null });
			await load;
		});
		expect(result.current.threads.map((row) => row.cardId)).toEqual([3]);
		expect(listMessageThreads).toHaveBeenNthCalledWith(2, 1, {
			cursor: 9,
			filter: "all",
		});
	});
});
