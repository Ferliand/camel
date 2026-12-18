import { describe, expect, it } from "vitest";
import {
	derivePrefix,
	formatCardKey,
	formatKey,
	parseKeyFromUrl,
} from "./tracker-key.js";

describe("tracker-key utilities", () => {
	it("derivePrefix matches workspaceInitials rules (keep in sync with client/src/shared/workspaceSwitcher.ts)", () => {
		expect(derivePrefix("Camel")).toBe("CA");
		expect(derivePrefix("My Workspace")).toBe("MW");
		expect(derivePrefix("Solo")).toBe("SO");
		expect(derivePrefix("")).toBe("?");
		expect(derivePrefix("Default Workspace")).toBe("DW");
		expect(derivePrefix("Team 2")).toBe("T2");
		expect(derivePrefix("Tester 284's Workspace")).toBe("T2");
		expect(derivePrefix("ß")).toBe("SS");
		expect(derivePrefix("A!")).toBe("A");
		expect(derivePrefix("-")).toBe("?");
		expect(derivePrefix("ßx")).toBe("SS");
		expect(derivePrefix("ß team")).toBe("SS");
	});

	it("formatKey and parseKeyFromUrl are inverse for valid keys", () => {
		expect(formatKey("CA", 42)).toBe("CA-42");
		expect(parseKeyFromUrl("CA-42")).toEqual({ prefix: "CA", keyNumber: 42 });
		expect(parseKeyFromUrl("T2-1")).toEqual({ prefix: "T2", keyNumber: 1 });
		expect(parseKeyFromUrl("28-1")).toEqual({ prefix: "28", keyNumber: 1 });
		expect(parseKeyFromUrl("2T-3")).toEqual({ prefix: "2T", keyNumber: 3 });
		expect(parseKeyFromUrl("bad")).toBeNull();
		expect(parseKeyFromUrl("not-a-key")).toBeNull();
		expect(parseKeyFromUrl("T2-")).toBeNull();
		expect(parseKeyFromUrl("ABC-1")).toBeNull();
	});

	it("formatCardKey derives the workspace prefix and tolerates missing parts", () => {
		expect(formatCardKey("Camel", 42)).toBe("CA-42");
		expect(formatCardKey("My Workspace", 7)).toBe("MW-7");
		expect(formatCardKey(null, 42)).toBeNull();
		expect(formatCardKey("Camel", null)).toBeNull();
		expect(formatCardKey(undefined, undefined)).toBeNull();
	});
});
