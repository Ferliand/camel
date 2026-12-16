// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	filterIconNames,
	iconLabel,
	normalizeIconQuery,
} from "./projectIconSearch";

const NAMES = [
	"calendar",
	"calendar-days",
	"calendar-x-2",
	"folder",
	"folder-open",
	"rocket",
	"grid-2x2",
] as const;

describe("normalizeIconQuery", () => {
	it("lowercases, trims and joins words with single hyphens", () => {
		expect(normalizeIconQuery("  Calendar   Days ")).toBe("calendar-days");
		expect(normalizeIconQuery("folder__open")).toBe("folder-open");
		expect(normalizeIconQuery("--rocket--")).toBe("rocket");
		expect(normalizeIconQuery("   ")).toBe("");
	});
});

describe("filterIconNames", () => {
	it("matches a spaced, mixed-case query against hyphenated names", () => {
		expect(filterIconNames(NAMES, "Calendar Days")).toEqual({
			results: ["calendar-days"],
			total: 1,
		});
	});

	it("returns only names that contain the query", () => {
		const { results, total } = filterIconNames(NAMES, "calendar");
		expect(results).toEqual(["calendar", "calendar-days", "calendar-x-2"]);
		expect(total).toBe(3);
	});

	it("caps results at the limit but reports the full total", () => {
		expect(filterIconNames(NAMES, "o", 2)).toEqual({
			results: ["folder", "folder-open"],
			total: 3,
		});
	});

	it("returns nothing when no name matches", () => {
		expect(filterIconNames(NAMES, "zebra")).toEqual({ results: [], total: 0 });
	});

	it("returns an empty match set for an empty query", () => {
		expect(filterIconNames(NAMES, "  ")).toEqual({ results: [], total: 0 });
	});
});

describe("iconLabel", () => {
	it("turns a kebab name into words", () => {
		expect(iconLabel("calendar-days")).toBe("calendar days");
	});
});
