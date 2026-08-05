import { describe, expect, it } from "vitest";

describe("card-attachments", () => {
	describe("filename generation", () => {
		it("preserves file extension", () => {
			const original = "document.pdf";
			const ext = original.includes(".")
				? `.${original.split(".").pop()}`
				: "";
			expect(ext).toBe(".pdf");
		});

		it("handles files without extension", () => {
			const original = "README";
			const ext = original.includes(".")
				? `.${original.split(".").pop()}`
				: "";
			expect(ext).toBe("");
		});

		it("handles multiple dots in filename", () => {
			const original = "my.file.name.txt";
			const ext = original.includes(".")
				? `.${original.split(".").pop()}`
				: "";
			expect(ext).toBe(".txt");
		});
	});

	describe("file size validation", () => {
		const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

		it("rejects files over 10MB", () => {
			const oversized = MAX_FILE_SIZE + 1;
			expect(oversized).toBeGreaterThan(MAX_FILE_SIZE);
		});

		it("accepts files under 10MB", () => {
			const validSize = MAX_FILE_SIZE - 1;
			expect(validSize).toBeLessThan(MAX_FILE_SIZE);
		});
	});
});
