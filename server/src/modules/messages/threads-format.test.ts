import { describe, expect, it } from "vitest";
import { EXCERPT_LENGTH, threadExcerpt } from "./threads-format.js";

describe("threadExcerpt", () => {
	it("collapses whitespace and trims", () => {
		expect(threadExcerpt("  Toggle states\n\nlook   great\t ")).toBe(
			"Toggle states look great",
		);
	});

	it("keeps short bodies whole", () => {
		expect(threadExcerpt("Ship it")).toBe("Ship it");
	});

	it("truncates to EXCERPT_LENGTH code points without splitting emoji", () => {
		const body = `${"😀".repeat(EXCERPT_LENGTH)}tail`;
		const excerpt = threadExcerpt(body);
		expect(Array.from(excerpt)).toHaveLength(EXCERPT_LENGTH);
		expect(excerpt).toBe("😀".repeat(EXCERPT_LENGTH));
	});
});
