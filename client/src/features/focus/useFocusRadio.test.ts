import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FocusSessionState } from "./focusTypes";
import { useFocusRadio } from "./useFocusRadio";

const url = "https://music.test/sub/list.json";
const getConfig = vi.hoisted(() => vi.fn());
vi.mock("../../api", () => ({ api: { focus: { getConfig } } }));
const manifest = () =>
	Response.json({
		tracks: [
			{ title: "A", path: "A song.mp3" },
			{ title: "B", path: "B.mp3" },
		],
	});
const fetchList = vi.fn(async () => manifest());
const play = vi.fn(async () => {});
const pause = vi.fn();
const load = vi.fn();
let players: Player[];
class Player {
	src = "";
	volume = 1;
	muted = false;
	play = play;
	pause = pause;
	load = load;
	onended: (() => void) | null = null;
	removeAttribute() {
		this.src = "";
	}
	constructor() {
		players.push(this);
	}
}
beforeEach(() => {
	vi.clearAllMocks();
	players = [];
	localStorage.clear();
	getConfig.mockResolvedValue({ playlistUrl: url });
	vi.stubGlobal("Audio", Player);
	vi.stubGlobal("fetch", fetchList);
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});
function mount() {
	return renderHook(
		({ state, id }: { state: FocusSessionState; id: number }) =>
			useFocusRadio(id, state),
		{ initialProps: { state: "running" as FocusSessionState, id: 1 } },
	);
}
it("stays idle until enabled, streams and loops the configured manifest and releases on disable", async () => {
	const h = mount();
	expect(getConfig).not.toHaveBeenCalled();
	expect(fetchList).not.toHaveBeenCalled();
	expect(players).toHaveLength(0);
	await act(async () => h.result.current.toggle());
	expect(fetchList).toHaveBeenCalledWith(url, expect.anything());
	const p = players[0];
	expect(p.src).toBe("https://music.test/sub/A%20song.mp3");
	const ended = p.onended;
	await act(async () => p.onended?.());
	expect(p.src).toContain("/B.mp3");
	await act(async () => p.onended?.());
	expect(p.src).toContain("A%20song");
	act(() => h.result.current.toggle());
	expect(p.src).toBe("");
	expect(load).toHaveBeenCalled();
	ended?.();
	expect(play).toHaveBeenCalledTimes(3);
});
it("ignores a late manifest after switching off", async () => {
	const pending = deferred<Response>();
	fetchList.mockReturnValueOnce(pending.promise);
	const h = mount();
	await act(async () => h.result.current.toggle());
	act(() => h.result.current.toggle());
	await act(async () => pending.resolve(manifest()));
	expect(play).not.toHaveBeenCalled();
});
it("ignores a stale rejection after pause, resumes in place and releases on switch", async () => {
	const pending = deferred<void>();
	play.mockReturnValueOnce(pending.promise);
	const h = mount();
	await act(async () => h.result.current.toggle());
	h.rerender({ id: 1, state: "paused" });
	expect(pause).toHaveBeenCalled();
	await act(async () => pending.reject(Error()));
	expect(h.result.current.failed).toBe(false);
	await act(async () => h.rerender({ id: 1, state: "running" }));
	expect(players).toHaveLength(1);
	expect(play).toHaveBeenCalledTimes(2);
	h.rerender({ id: 2, state: "ready" });
	expect(players[0].src).toBe("");
});
it("rejects foreign media", async () => {
	fetchList.mockResolvedValueOnce(
		Response.json({ tracks: [{ title: "X", path: "//foreign.test/song" }] }),
	);
	const h = mount();
	await act(async () => h.result.current.toggle());
	expect(h.result.current.failed).toBe(true);
	expect(play).not.toHaveBeenCalled();
});

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((ok, fail) => {
		resolve = ok;
		reject = fail;
	});
	return { resolve, reject, promise };
}
