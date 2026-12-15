import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeWorkItem } from "../../shared/trackerFixtures.test-support";
import { useTrackerProjectItems } from "./useTrackerProjectItems";

const status = {
	id: 1,
	kind: "status" as const,
	name: "Todo",
	position: 1,
	colour: "x",
};

describe("useTrackerProjectItems", () => {
	it("counts a direct optimistic write as pending until every release", () => {
		const { result } = renderHook(() => useTrackerProjectItems());
		const releaseA = result.current.trackWrite("CA-1");
		const releaseB = result.current.trackWrite("CA-1");
		expect(result.current.hasPending("CA-1")).toBe(true);
		releaseA();
		expect(result.current.hasPending("CA-1")).toBe(true);
		releaseB();
		expect(result.current.hasPending("CA-1")).toBe(false);
	});

	it("keeps an optimistic value at the same version during a direct write", () => {
		const { result } = renderHook(() => useTrackerProjectItems());
		const server = makeWorkItem({
			id: 1,
			key: "CA-1",
			status,
			title: "Server",
		});
		act(() => result.current.beginItemsLoad()([server]));
		const optimistic = { ...server, title: "Optimistic" };
		act(() => result.current.updateItems(() => [optimistic]));
		const release = result.current.trackWrite("CA-1");
		act(() => result.current.beginItemsLoad()([server]));
		expect(result.current.items[0]?.title).toBe("Optimistic");
		release();
	});

	it("does not revive a key a live event deleted", () => {
		const { result } = renderHook(() => useTrackerProjectItems());
		const install = result.current.beginItemsLoad();
		result.current.deletedKeysRef.current.add("CA-1");
		act(() =>
			install([
				makeWorkItem({ id: 1, key: "CA-1", status }),
				makeWorkItem({ id: 2, key: "CA-2", status }),
			]),
		);
		expect(result.current.items.map((it) => it.key)).toEqual(["CA-2"]);
	});
});
