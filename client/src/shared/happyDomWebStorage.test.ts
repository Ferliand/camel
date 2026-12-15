import { describe, expect, it } from "vitest";

// Runs on the default happy-dom environment, on every Node version CI uses.
// Node 26 ships an undefined `localStorage` getter that Vitest leaves on the
// global; testSetup.ts must replace it with happy-dom storage (issue #317).
describe("happy-dom web storage", () => {
	it("runs on happy-dom", () => {
		expect(typeof (globalThis as { happyDOM?: unknown }).happyDOM).not.toBe(
			"undefined",
		);
	});

	it.each([
		"localStorage",
		"sessionStorage",
	] as const)("exposes a working %s", (key) => {
		const storage = globalThis[key];
		expect(storage).toBeInstanceOf(Storage);
		storage.setItem("probe", "1");
		expect(storage.getItem("probe")).toBe("1");
		storage.removeItem("probe");
		expect(storage.getItem("probe")).toBeNull();
	});

	it("keeps localStorage and sessionStorage separate", () => {
		localStorage.setItem("probe", "local");
		expect(sessionStorage.getItem("probe")).toBeNull();
		localStorage.removeItem("probe");
	});

	it("reports no reduced-motion preference", () => {
		expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(
			false,
		);
	});
});
