import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FocusRadio, FocusRadioActions, RadioProvider } from "./FocusRadio";
import type { FocusSessionState } from "./focusTypes";

vi.mock("../../api", () => ({
	api: {
		focus: {
			getConfig: async () => ({ playlistUrl: "https://music.test/list.json" }),
		},
	},
}));
const play = vi.fn(async () => {});
const pause = vi.fn();
const load = vi.fn();
let audio: HTMLAudioElement;
beforeEach(() => {
	vi.clearAllMocks();
	localStorage.clear();
	vi.stubGlobal(
		"fetch",
		vi.fn(async () =>
			Response.json({ tracks: [{ title: "Snow Drift", path: "snow.mp3" }] }),
		),
	);
	vi.stubGlobal(
		"Audio",
		class {
			constructor() {
				audio = Object.assign(document.createElement("audio"), {
					play,
					pause,
					load,
				});
				return audio;
			}
		},
	);
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});
function view(state: FocusSessionState) {
	return (
		<RadioProvider id={1} state={state}>
			<FocusRadio />
		</RadioProvider>
	);
}
const click = (name: string) =>
	fireEvent.click(screen.getByRole("button", { name }));
it("persists opt-in and zero volume and follows Start, Pause, Resume and Finish", async () => {
	const first = render(view("ready"));
	click("Play Lo-fi radio");
	fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
	expect(play).not.toHaveBeenCalled();
	first.unmount();
	const h = render(view("ready"));
	click("Mute Lo-fi radio");
	expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("0");
	await act(async () => h.rerender(view("running")));
	expect(screen.getByText("Snow Drift")).toBeTruthy();
	expect(play).toHaveBeenCalledTimes(1);
	expect(audio.volume).toBe(0);
	expect(audio.muted).toBe(true);
	h.rerender(view("paused"));
	expect(pause).toHaveBeenCalled();
	await act(async () => h.rerender(view("running")));
	expect(play).toHaveBeenCalledTimes(2);
	h.rerender(view("finished"));
	expect(load).toHaveBeenCalled();
	click("Pause Lo-fi radio");
	h.unmount();
	render(view("running"));
	expect(play).toHaveBeenCalledTimes(2);
});
it.each([
	"manifest",
	"blocked",
	"media",
])("retries a %s failure", async (kind) => {
	if (kind === "manifest") vi.mocked(fetch).mockRejectedValueOnce(Error());
	if (kind === "blocked") play.mockRejectedValueOnce(Error());
	render(view("running"));
	await act(async () => {
		click("Play Lo-fi radio");
	});
	if (kind === "media")
		act(() => {
			audio.onerror?.(new Event("error"));
		});
	expect(screen.getByRole("status").textContent).toContain("unavailable");
	await act(async () => {
		click("Retry radio");
	});
	expect(screen.queryByRole("status")).toBeNull();
	expect(load).toHaveBeenCalledTimes(kind === "media" ? 1 : 0);
	expect(play).toHaveBeenCalledTimes(kind === "manifest" ? 1 : 2);
	expect(fetch).toHaveBeenCalledTimes(kind === "manifest" ? 2 : 1);
});
it("ignores a rejected retry after pause", async () => {
	play.mockRejectedValueOnce(Error());
	const h = render(view("running"));
	await act(async () => {
		click("Play Lo-fi radio");
	});
	let reject!: (reason: Error) => void;
	play.mockImplementationOnce(
		() =>
			new Promise<void>((_, fail) => {
				reject = fail;
			}),
	);
	click("Retry radio");
	h.rerender(view("paused"));
	await act(async () => reject(Error()));
	expect(screen.queryByRole("status")).toBeNull();
});
it("keeps playing when the focus route gives way to sidebar controls", async () => {
	const h = render(view("running"));
	await act(async () => {
		click("Play Lo-fi radio");
	});
	const original = audio;
	h.rerender(
		<RadioProvider id={1} state="running">
			<FocusRadioActions />
		</RadioProvider>,
	);
	expect(audio).toBe(original);
	expect(pause).not.toHaveBeenCalled();
	click("Mute Lo-fi radio");
	expect(audio.muted).toBe(true);
	expect(play).toHaveBeenCalledTimes(1);
	click("Unmute Lo-fi radio");
	expect(audio.muted).toBe(false);
	click("Pause Lo-fi radio");
	expect(pause).toHaveBeenCalled();
	await act(async () => {
		click("Play Lo-fi radio");
	});
	expect(play).toHaveBeenCalledTimes(2);
});
