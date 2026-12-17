import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FocusRadio, RadioProvider } from "./FocusRadio";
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
