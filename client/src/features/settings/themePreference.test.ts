import { afterEach, expect, it, vi } from "vitest";
import { type Appearance, readTheme, saveTheme } from "./themePreference";

afterEach(() => {
	vi.restoreAllMocks();
	localStorage.removeItem("camel:theme:1");
	localStorage.removeItem("camel:theme:2");
});

const fallback: Appearance = { theme: "pastel", mode: "light" };
it("defaults to Pastel Light", () => expect(readTheme(1)).toEqual(fallback));
it.each(["pastel", "apple", "dark"])("reads legacy %s", (value) => {
	localStorage.setItem("camel:theme:1", value);
	expect(readTheme(1)).toEqual({
		theme: value === "pastel" ? "pastel" : "apple",
		mode: value === "dark" ? "dark" : "light",
	});
});
it.each(["light", "dark", "system"] as const)("round trips %s", (mode) => {
	const pair = { theme: "apple", mode } as const;
	saveTheme(1, pair);
	expect(readTheme(1)).toEqual(pair);
	expect(readTheme(2)).toEqual(fallback);
});
it.each([
	"null",
	"{}",
	'{"theme":"apple","mode":"bad"}',
	'{"theme":"dark","mode":"light"}',
	"",
	"Dark",
	" dark",
	"unknown",
	'"apple"',
	"{",
])("rejects %j", (value) => {
	localStorage.setItem("camel:theme:1", value);
	expect(readTheme(1)).toEqual(fallback);
});

function denied(): never {
	throw new Error("Storage unavailable");
}

it("handles a denied storage getter", () => {
	vi.spyOn(window, "localStorage", "get").mockImplementation(denied);
	expect(readTheme(1)).toEqual(fallback);
	expect(() => saveTheme(1, fallback)).not.toThrow();
});

it("handles read and write errors", () => {
	vi.spyOn(localStorage, "getItem").mockImplementation(denied);
	vi.spyOn(localStorage, "setItem").mockImplementation(denied);
	expect(readTheme(1)).toEqual(fallback);
	expect(() => saveTheme(1, fallback)).not.toThrow();
});
