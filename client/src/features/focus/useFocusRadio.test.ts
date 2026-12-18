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
	onerror: (() => void) | null = null;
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
it("plays the manifest without AbortSignal.throwIfAborted", async () => {
	const prototype = AbortSignal.prototype;
	const original = Object.getOwnPropertyDescriptor(prototype, "throwIfAborted");
	Object.defineProperty(prototype, "throwIfAborted", {
		configurable: true,
		value: undefined,
	});
	try {
		const h = mount();
		await act(async () => h.result.current.toggle());
		expect(fetchList).toHaveBeenCalledWith(url, expect.anything());
		expect(play).toHaveBeenCalledTimes(1);
		expect(h.result.current.failed).toBe(false);
	} finally {
		if (original) Object.defineProperty(prototype, "throwIfAborted", original);
		else Reflect.deleteProperty(prototype, "throwIfAborted");
	}
});
it("skips the manifest when disabled while loading config", async () => {
	const pending = deferred<{ playlistUrl: string }>();
	getConfig.mockReturnValueOnce(pending.promise);
	const h = mount();
	await act(async () => h.result.current.toggle());
	expect(getConfig).toHaveBeenCalledOnce();
	act(() => h.result.current.toggle());
	await act(async () => pending.resolve({ playlistUrl: url }));
	expect(fetchList).not.toHaveBeenCalled();
	expect(play).not.toHaveBeenCalled();
	expect(h.result.current.failed).toBe(false);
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

it("advances once per media retry and ignores stale play failures", async () => {
	const pending = deferred<void>();
	play.mockReturnValueOnce(pending.promise);
	const h = mount();
	await act(async () => h.result.current.toggle());
	const p = players[0];
	act(() => p.onerror?.());
	expect(h.result.current.failed).toBe(true);
	await act(async () => h.result.current.retry());
	expect(p.src).toContain("B.mp3");
	await act(async () => pending.reject(Error()));
	expect(h.result.current.failed).toBe(false);
	act(() => p.onerror?.());
	expect(play).toHaveBeenCalledTimes(2);
	await act(async () => h.result.current.retry());
	expect(p.src).toContain("A%20song");
	expect(play).toHaveBeenCalledTimes(3);
});
it("retries browser denial without skipping", async () => {
	play.mockRejectedValueOnce(Error());
	const h = mount();
	await act(async () => h.result.current.toggle());
	const src = players[0].src;
	await act(async () => h.result.current.retry());
	expect(players[0].src).toBe(src);
	expect(play).toHaveBeenCalledTimes(2);
});
function storage(
	key: string | null,
	newValue: string | null,
	storageArea = localStorage,
) {
	act(() => {
		window.dispatchEvent(
			new StorageEvent("storage", { key, newValue, storageArea }),
		);
	});
}
it.each([
	["focus.radio.enabled", "false"],
	["focus.radio.enabled", null],
	[null, null],
])("stops playback on remote opt-out %s %s", async (key, value) => {
	const h = mount();
	storage("focus.radio.enabled", "true");
	expect(players).toHaveLength(0);
	await act(async () => h.result.current.toggle());
	storage("focus.radio.enabled", "false", sessionStorage);
	storage("unrelated", null);
	expect(h.result.current.enabled).toBe(true);
	storage(key, value);
	expect(h.result.current.enabled).toBe(false);
	expect(players[0].src).toBe("");
});
it("cancels pending playback on remote opt-out", async () => {
	const pending = deferred<Response>();
	fetchList.mockReturnValueOnce(pending.promise);
	const h = mount();
	await act(async () => h.result.current.toggle());
	storage("focus.radio.enabled", "false");
	await act(async () => pending.resolve(manifest()));
	expect(play).not.toHaveBeenCalled();
});
