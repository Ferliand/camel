import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkspaceToday } from "./useWorkspaceToday";

beforeEach(() => {
	vi.useFakeTimers();
	// 23:59:30 on Sunday 13 Dec in Jakarta (UTC+7).
	vi.setSystemTime(new Date("2026-12-13T16:59:30Z"));
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("useWorkspaceToday", () => {
	it("moves to the next workspace-local day while the board stays open", () => {
		const { result } = renderHook(() =>
			useWorkspaceToday("Asia/Jakarta", true),
		);
		expect(result.current).toBe("2026-12-13");

		act(() => {
			vi.advanceTimersByTime(60_000);
		});

		expect(result.current).toBe("2026-12-14");
	});

	it("catches up when the tab becomes visible again", () => {
		const { result } = renderHook(() =>
			useWorkspaceToday("Asia/Jakarta", true),
		);
		vi.setSystemTime(new Date("2026-12-13T18:00:00Z"));

		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});

		expect(result.current).toBe("2026-12-14");
	});

	it("does not keep a clock running when Due this week is off", () => {
		renderHook(() => useWorkspaceToday("Asia/Jakarta", false));

		expect(vi.getTimerCount()).toBe(0);
	});
});
