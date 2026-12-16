import { afterEach, expect, it, vi } from "vitest";
import { readTheme, saveTheme } from "./themePreference";

afterEach(() => {
	vi.restoreAllMocks();
	localStorage.removeItem("camel:theme:1");
	localStorage.removeItem("camel:theme:2");
});

it("defaults to Pastel without a preference", () => {
	expect(readTheme(1)).toBe("pastel");
});

it.each([
	"pastel",
	"dark",
	"apple",
] as const)("restores %s for its owner only", (theme) => {
	expect(saveTheme(1, theme)).toBe(theme);
	expect(localStorage.getItem("camel:theme:1")).toBe(theme);
	saveTheme(2, "dark");
	expect(readTheme(1)).toBe(theme);
	expect(readTheme(2)).toBe("dark");
});

it.each([
	"",
	"Dark",
	" dark",
	"unknown",
	'"apple"',
	"{",
])("rejects %j", (value) => {
	localStorage.setItem("camel:theme:1", value);
	expect(readTheme(1)).toBe("pastel");
});

function denied(): never {
	throw new Error("Storage unavailable");
}

it("handles a denied storage getter", () => {
	vi.spyOn(window, "localStorage", "get").mockImplementation(denied);
	expect(readTheme(1)).toBe("pastel");
	expect(saveTheme(1, "dark")).toBe("pastel");
});

it("handles read and write errors", () => {
	vi.spyOn(localStorage, "getItem").mockImplementation(denied);
	vi.spyOn(localStorage, "setItem").mockImplementation(denied);
	expect(readTheme(1)).toBe("pastel");
	expect(saveTheme(1, "apple")).toBe("pastel");
});
