import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardRealtimeEvent } from "./useCardRealtime";

// Mock useBoard
const mockUseBoard = vi.fn();
vi.mock("../context/BoardContext", () => ({
	useBoard: () => mockUseBoard(),
}));

// Mock EventSource
class MockEventSource {
	static instances: MockEventSource[] = [];
	url: string;
	close = vi.fn();
	private listeners = new Map<string, Array<(e: MessageEvent) => void>>();

	constructor(url: string) {
		this.url = url;
		MockEventSource.instances.push(this);
	}

	addEventListener(type: string, handler: (e: MessageEvent) => void) {
		const list = this.listeners.get(type) ?? [];
		list.push(handler);
		this.listeners.set(type, list);
	}

	emit(data: unknown) {
		const event = { data: JSON.stringify(data) } as MessageEvent;
		for (const handler of this.listeners.get("message") ?? []) {
			handler(event);
		}
	}

	static reset() {
		MockEventSource.instances = [];
	}
}

vi.stubGlobal("EventSource", MockEventSource);

afterEach(() => {
	cleanup();
	MockEventSource.reset();
	vi.restoreAllMocks();
});

describe("useCardRealtime", () => {
	it("exports expected types", async () => {
		const mod = await import("./useCardRealtime");
		expect(typeof mod.useCardRealtime).toBe("function");
		expect(typeof mod.useCardRealtimeRefresh).toBe("function");
	});

	it("useCardRealtime accepts a handler without throwing", async () => {
		const { useCardRealtime } = await import("./useCardRealtime");
		mockUseBoard.mockReturnValue({ activeWorkspaceId: 1 });

		const handler = vi.fn();
		renderHook(() => useCardRealtime(handler));
		// No assertion needed — just verifying it doesn't throw
	});

	it("useCardRealtimeRefresh accepts cardId and fetchFn without throwing", async () => {
		const { useCardRealtimeRefresh } = await import("./useCardRealtime");
		mockUseBoard.mockReturnValue({ activeWorkspaceId: 1 });

		const fetchFn = vi.fn();
		renderHook(() => useCardRealtimeRefresh(42, fetchFn));
		// No assertion needed — verifying it doesn't throw
	});

	it("handles null workspaceId gracefully", async () => {
		const { useCardRealtime } = await import("./useCardRealtime");
		mockUseBoard.mockReturnValue({ activeWorkspaceId: null });

		const handler = vi.fn();
		renderHook(() => useCardRealtime(handler));
		// No assertion needed — verifying it doesn't throw with null workspace
	});
});

describe("CardRealtimeEvent type", () => {
	it("has expected event types", async () => {
		const events: CardRealtimeEvent[] = [
			{ type: "card.attachment.added", cardId: 1, payload: { attachmentId: 10 } },
			{ type: "card.attachment.deleted", cardId: 1, payload: { attachmentId: 10 } },
			{ type: "card.comment.added", cardId: 1, payload: { commentId: 20 } },
			{ type: "card.comment.updated", cardId: 1, payload: { commentId: 20 } },
			{ type: "card.comment.deleted", cardId: 1, payload: { commentId: 20 } },
		];
		expect(events).toHaveLength(5);
		expect(events[0].type).toBe("card.attachment.added");
		expect(events[4].type).toBe("card.comment.deleted");
	});
});
