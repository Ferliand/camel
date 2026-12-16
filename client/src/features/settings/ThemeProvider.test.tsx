import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "./ThemeProvider";

function Editor({ workspace }: { workspace: string }) {
	const { theme, setTheme, mode, setMode } = useTheme();
	return (
		<>
			<input aria-label="Draft" />
			<button type="button" onClick={() => setTheme("pastel")}>
				Pastel
			</button>
			<button type="button" onClick={() => setMode("system")}>
				Auto
			</button>
			<button type="button" onClick={() => setMode("light")}>
				Manual
			</button>
			<button type="button" onClick={() => setTheme("apple")}>
				{workspace}-{theme}
			</button>
			<button
				type="button"
				onClick={() => {
					setMode("system");
					setTheme("apple");
				}}
			>
				{mode}
			</button>
		</>
	);
}
function app(userId: number, workspace = "A") {
	return (
		<ThemeProvider key={userId} userId={userId}>
			<Editor workspace={workspace} />
		</ThemeProvider>
	);
}
const root = document.documentElement;
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	localStorage.removeItem("camel:theme:1");
	localStorage.removeItem("camel:theme:2");
});

it("switches in place and restores each account across workspaces and reloads", () => {
	localStorage.setItem("camel:theme:1", "dark");
	const view = render(app(1));
	expect(root.dataset.theme).toBe("apple");
	expect(root.dataset.colorMode).toBe("dark");
	expect(JSON.parse(localStorage.getItem("camel:theme:1")!)).toEqual({
		theme: "apple",
		mode: "dark",
	});
	fireEvent.click(screen.getByText("dark"));
	const input = screen.getByLabelText<HTMLInputElement>("Draft");
	input.focus();
	fireEvent.input(input, { target: { value: "unfinished" } });
	expect(screen.getByText("system")).toBeTruthy();
	expect(root.dataset.theme).toBe("apple");
	expect(document.activeElement).toBe(input);
	expect(screen.getByLabelText("Draft")).toBe(input);
	expect(input.value).toBe("unfinished");
	view.rerender(app(1, "B"));
	expect(screen.getByText("system")).toBeTruthy();
	expect(screen.getByText("B-apple")).toBeTruthy();
	view.rerender(app(2));
	expect(screen.getByText("light")).toBeTruthy();
	expect(root.dataset.theme).toBe("pastel");
	view.unmount();
	expect(root.hasAttribute("data-theme")).toBe(false);
	render(app(1));
	expect(screen.getByText("system")).toBeTruthy();
	expect(root.dataset.theme).toBe("apple");
});

it("keeps the app usable when storage is blocked", () => {
	vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
		throw new Error("denied");
	});
	render(app(1));
	fireEvent.click(screen.getByText("A-pastel"));
	expect(root.dataset.theme).toBe("apple");
});
it("keeps legacy dark when migration cannot write", () => {
	localStorage.setItem("camel:theme:1", "dark");
	vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
		throw Error("denied");
	});
	render(app(1));
	expect(screen.getByText("dark")).toBeTruthy();
});

it("follows OS changes only in System and keeps independent choices", () => {
	const query = Object.assign(new EventTarget(), { matches: true });
	const remove = vi.spyOn(query, "removeEventListener");
	const match = vi.fn(() => query);
	vi.stubGlobal("matchMedia", match);
	const view = render(app(1));
	expect(root.dataset.colorMode).toBe("light");
	fireEvent.click(screen.getByText("Auto"));
	expect(match).not.toHaveBeenCalled();
	expect(root.dataset.colorMode).toBe("light");
	fireEvent.click(screen.getByText("A-pastel"));
	expect(match).toHaveBeenCalledWith("(prefers-color-scheme: dark)");
	expect(root.dataset.colorMode).toBe("dark");
	query.matches = false;
	query.dispatchEvent(new Event("change"));
	expect(root.dataset.colorMode).toBe("light");
	expect(JSON.parse(localStorage.getItem("camel:theme:1")!)).toEqual({
		theme: "apple",
		mode: "system",
	});
	fireEvent.click(screen.getByText("Manual"));
	expect(remove).toHaveBeenCalled();
	query.matches = true;
	query.dispatchEvent(new Event("change"));
	expect(root.dataset.colorMode).toBe("light");
	fireEvent.click(screen.getByText("Auto"));
	expect(root.dataset.colorMode).toBe("dark");
	expect(root.dataset.theme).toBe("apple");
	remove.mockClear();
	view.unmount();
	expect(remove).toHaveBeenCalledOnce();
	expect(root.dataset.colorMode).toBeUndefined();
});
it("falls back to light without matchMedia", () => {
	vi.stubGlobal("matchMedia", undefined);
	render(app(1));
	fireEvent.click(screen.getByText("A-pastel"));
	fireEvent.click(screen.getByText("Auto"));
	expect(root.dataset.colorMode).toBe("light");
});

it.each([
	"dark",
	"system",
])("keeps Apple %s through Pastel and reload", (mode) => {
	const query = Object.assign(new EventTarget(), { matches: true });
	const remove = vi.spyOn(query, "removeEventListener");
	vi.stubGlobal("matchMedia", () => query);
	localStorage.setItem(
		"camel:theme:1",
		JSON.stringify({ theme: "pastel", mode }),
	);
	const view = render(app(1));
	expect(root.dataset.theme).toBe("pastel");
	expect(root.dataset.colorMode).toBe("light");
	fireEvent.click(screen.getByText("A-pastel"));
	expect(root.dataset.colorMode).toBe("dark");
	fireEvent.click(screen.getByText("Pastel"));
	expect(root.dataset.colorMode).toBe("light");
	if (mode === "system") expect(remove).toHaveBeenCalledOnce();
	view.unmount();
	query.matches = false;
	render(app(1));
	expect(root.dataset.colorMode).toBe("light");
	fireEvent.click(screen.getByText("A-pastel"));
	expect(screen.getByText(mode)).toBeTruthy();
	expect(root.dataset.colorMode).toBe(mode === "dark" ? "dark" : "light");
});
