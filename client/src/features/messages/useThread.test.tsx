import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../shared/apiRequest";
import type { MessageThread } from "./messagesTypes";

const getMessageThread = vi.fn();
vi.mock("../../api", () => ({
	api: { getMessageThread: (...args: unknown[]) => getMessageThread(...args) },
}));

const row: MessageThread = {
	cardId: 2,
	key: null,
	title: "Task",
	status: null,
	commentCount: 1,
	unread: false,
	mentioned: false,
	lastComment: {
		id: 4,
		excerpt: "Hi",
		createdAt: "2026-12-01T00:00:00Z",
		author: null,
	},
};
const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

describe("useThread", () => {
	it("reports loading, ready, and not-found without requesting a null card", async () => {
		getMessageThread.mockReset().mockResolvedValue({ thread: row });
		const { useThread } = await import("./useThread");
		const { result, rerender } = renderHook(
			({ cardId }) => useThread(1, cardId),
			{ initialProps: { cardId: 2 as number | null } },
		);
		expect(result.current.status).toBe("loading");
		await waitFor(() => expect(result.current.status).toBe("ready"));
		rerender({ cardId: null });
		await waitFor(() => expect(result.current.status).toBe("not-found"));
		expect(getMessageThread).toHaveBeenCalledTimes(1);
	});

	it("maps 404 to not-found and retries other failures", async () => {
		getMessageThread
			.mockReset()
			.mockRejectedValueOnce(new ApiError("gone", 404))
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValueOnce({ thread: row });
		const { useThread } = await import("./useThread");
		const { result } = renderHook(() => useThread(1, 2));
		await waitFor(() => expect(result.current.status).toBe("not-found"));
		act(() => result.current.retry());
		await waitFor(() => expect(result.current.status).toBe("error"));
		act(() => result.current.retry());
		await waitFor(() => expect(result.current.status).toBe("ready"));
	});

	it("discards a response for a previous card", async () => {
		getMessageThread.mockReset();
		const old = deferred<{ thread: MessageThread }>();
		getMessageThread
			.mockReturnValueOnce(old.promise)
			.mockResolvedValueOnce({ thread: { ...row, cardId: 3 } });
		const { useThread } = await import("./useThread");
		const { result, rerender } = renderHook(
			({ cardId }) => useThread(1, cardId),
			{ initialProps: { cardId: 2 } },
		);
		rerender({ cardId: 3 });
		await waitFor(() => expect(result.current.thread?.cardId).toBe(3));
		await act(async () => old.resolve({ thread: row }));
		expect(result.current.thread?.cardId).toBe(3);
	});
});
