import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "./ThemeProvider";

function Editor({ workspace }: { workspace: string }) {
	const { theme, setTheme, mode, setMode } = useTheme();
	return (
		<>
			<input aria-label="Draft" />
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
	localStorage.removeItem("camel:theme:1");
	localStorage.removeItem("camel:theme:2");
});

it("switches in place and restores each account across workspaces and reloads", () => {
	localStorage.setItem("camel:theme:1", "dark");
	const view = render(app(1));
	expect(root.dataset.theme).toBe("pastel");
	expect(JSON.parse(localStorage.getItem("camel:theme:1")!)).toEqual({
		theme: "pastel",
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
	vi.spyOn(localStorage, "setItem").mockImplementation(() => {
		throw Error("denied");
	});
	render(app(1));
	expect(screen.getByText("dark")).toBeTruthy();
});
