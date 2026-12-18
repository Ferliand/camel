import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../shared/apiRequest";
import { useThreadLiveUpdates } from "./useThreadLiveUpdates";

const getMessageThread = vi.fn();
vi.mock("../../api", () => ({
	api: { getMessageThread: (...args: unknown[]) => getMessageThread(...args) },
}));

const thread = (cardId: number, unread = false) => ({
	cardId,
	key: null,
	title: `Task ${cardId}`,
	status: null,
	commentCount: 1,
	unread,
	mentioned: false,
	lastComment: {
		id: cardId,
		excerpt: "Hi",
		createdAt: "2026-12-01",
		author: null,
	},
});
type CardEvent = { type: string; cardId: number; workspaceId?: number };
type CreatedEvent = { cardId: number | null; type: string };
const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

let cardListener: ((event: CardEvent) => void) | undefined;
let createdListener: ((event: CreatedEvent) => void) | undefined;
const subscribeCardEvents = vi.fn((listener: typeof cardListener) => {
	cardListener = listener;
	return () => {};
});
const subscribeCreated = vi.fn((listener: typeof createdListener) => {
	createdListener = listener;
	return () => {};
});
const upsert = vi.fn();
const remove = vi.fn();
const clearRead = vi.fn();
const refreshFirstPage = vi.fn();
const base = {
	workspaceId: 1 as number | null,
	openCardId: null as number | null,
	subscribeCardEvents,
	subscribeCreated,
	connectionRevision: 0,
	loading: false,
	upsert,
	remove,
	clearRead,
	refreshFirstPage,
};
const emitCard = (event: CardEvent) => act(() => cardListener?.(event));
const emitCreated = (event: CreatedEvent) =>
	act(() => createdListener?.(event));

beforeEach(() => {
	getMessageThread.mockReset();
	upsert.mockReset();
	remove.mockReset();
	clearRead.mockReset();
	refreshFirstPage.mockReset();
	subscribeCardEvents.mockClear();
	subscribeCreated.mockClear();
});

describe("useThreadLiveUpdates", () => {
	it("fetches this workspace comment events only", async () => {
		getMessageThread.mockResolvedValue({ thread: thread(4) });
		renderHook(() => useThreadLiveUpdates(base));
		emitCard({ type: "comment.created", cardId: 4, workspaceId: 1 });
		await act(async () => {});
		emitCard({ type: "comment.created", cardId: 5, workspaceId: 2 });
		expect(getMessageThread).toHaveBeenCalledTimes(1);
		expect(getMessageThread).toHaveBeenCalledWith(1, 4);
		expect(upsert).toHaveBeenCalledWith(thread(4));
	});

	it("refetches a notification and upserts its unread state", async () => {
		getMessageThread
			.mockResolvedValueOnce({ thread: thread(4, false) })
			.mockResolvedValueOnce({ thread: thread(4, true) });
		renderHook(() => useThreadLiveUpdates(base));
		emitCard({ type: "comment.created", cardId: 4 });
		await act(async () => {});
		emitCreated({ cardId: 4, type: "commented" });
		await act(async () => {});
		expect(getMessageThread).toHaveBeenCalledTimes(2);
		expect(upsert).toHaveBeenLastCalledWith(thread(4, true));
	});

	it("removes a thread after a 404", async () => {
		getMessageThread.mockRejectedValue(new ApiError("gone", 404));
		renderHook(() => useThreadLiveUpdates(base));
		emitCard({ type: "comment.created", cardId: 4 });
		await act(async () => {});
		expect(remove).toHaveBeenCalledWith(4);
	});

	it("coalesces in-flight events into exactly one trailing request", async () => {
		const first = deferred<{ thread: ReturnType<typeof thread> }>();
		getMessageThread
			.mockReturnValueOnce(first.promise)
			.mockResolvedValueOnce({ thread: thread(4) });
		renderHook(() => useThreadLiveUpdates(base));
		emitCard({ type: "comment.created", cardId: 4 });
		emitCard({ type: "comment.created", cardId: 4 });
		emitCard({ type: "comment.created", cardId: 4 });
		expect(getMessageThread).toHaveBeenCalledTimes(1);
		await act(async () => first.resolve({ thread: thread(4) }));
		await act(async () => {});
		expect(getMessageThread).toHaveBeenCalledTimes(2);
	});

	it("delivers an in-flight result when openCardId changes", async () => {
		const pending = deferred<{ thread: ReturnType<typeof thread> }>();
		getMessageThread.mockReturnValue(pending.promise);
		const { rerender } = renderHook(
			({ openCardId }) => useThreadLiveUpdates({ ...base, openCardId }),
			{ initialProps: { openCardId: null as number | null } },
		);
		emitCard({ type: "comment.created", cardId: 4 });
		rerender({ openCardId: 4 });
		await act(async () => pending.resolve({ thread: thread(4) }));
		expect(upsert).toHaveBeenCalledWith(thread(4));
	});

	it("discards a result from a previous workspace", async () => {
		const pending = deferred<{ thread: ReturnType<typeof thread> }>();
		getMessageThread.mockReturnValue(pending.promise);
		const { rerender } = renderHook(
			({ workspaceId }) => useThreadLiveUpdates({ ...base, workspaceId }),
			{ initialProps: { workspaceId: 1 as number | null } },
		);
		emitCard({ type: "comment.created", cardId: 4, workspaceId: 1 });
		rerender({ workspaceId: 2 });
		await act(async () => pending.resolve({ thread: thread(4) }));
		expect(upsert).not.toHaveBeenCalled();
	});

	it("clears read for a non-open card only", async () => {
		getMessageThread.mockResolvedValue({ thread: thread(4) });
		renderHook(() => useThreadLiveUpdates({ ...base, openCardId: 5 }));
		emitCreated({ cardId: 4, type: "commented" });
		emitCreated({ cardId: 5, type: "commented" });
		expect(clearRead).toHaveBeenCalledTimes(1);
		expect(clearRead).toHaveBeenCalledWith(4);
	});

	it("refreshes after loading finishes following a connection revision", () => {
		const { rerender } = renderHook(
			({ loading, connectionRevision }) =>
				useThreadLiveUpdates({ ...base, loading, connectionRevision }),
			{ initialProps: { loading: true, connectionRevision: 0 } },
		);
		rerender({ loading: true, connectionRevision: 1 });
		expect(refreshFirstPage).not.toHaveBeenCalled();
		rerender({ loading: false, connectionRevision: 1 });
		expect(refreshFirstPage).toHaveBeenCalledTimes(1);
	});
});
