import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { parseWith, sendValidationError } from "./http.js";

const schema = z.object({
	title: z.string({ error: "title is required" }),
	count: z.number({ error: "count must be a number" }),
});

describe("parseWith", () => {
	it("returns parsed data on success", () => {
		expect(parseWith(schema, { title: "a", count: 1 })).toEqual({
			ok: true,
			data: { title: "a", count: 1 },
		});
	});

	it("uses the first issue message as error", () => {
		expect(parseWith(schema, {})).toEqual({
			ok: false,
			body: { error: "title is required" },
		});
	});

	it("lets the caller override the message", () => {
		expect(parseWith(schema, {}, { message: "Invalid request body" })).toEqual({
			ok: false,
			body: { error: "Invalid request body" },
		});
	});

	it("builds fieldErrors from the first path segment when requested", () => {
		expect(
			parseWith(
				schema,
				{},
				{ message: "Some fields are invalid", fieldErrors: true },
			),
		).toEqual({
			ok: false,
			body: {
				error: "Some fields are invalid",
				fieldErrors: {
					title: "title is required",
					count: "count must be a number",
				},
			},
		});
	});

	it("validates toString and strips a declared __proto__ key from object data", () => {
		const fields = z.object({
			toString: z.string({ error: "a" }),
			["__proto__"]: z.string({ error: "b" }),
		});
		const input = JSON.parse('{"toString":1,"__proto__":1}');
		expect(parseWith(fields, input, { fieldErrors: true })).toEqual({
			ok: false,
			body: { error: "a", fieldErrors: { toString: "a" } },
		});

		const result = parseWith(
			fields,
			JSON.parse('{"toString":"valid","__proto__":1}'),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.toString).toBe("valid");
		expect(Object.hasOwn(result.data, "__proto__")).toBe(false);
		expect(Object.getPrototypeOf(result.data)).toBe(Object.prototype);
	});

	it("keeps field names that collide with Object.prototype members", () => {
		// Exercise issue mapping independently of Zod’s object key filtering.
		const fields = z.unknown().superRefine((_, ctx) => {
			ctx.addIssue({ code: "custom", path: ["toString"], message: "a" });
			ctx.addIssue({ code: "custom", path: ["__proto__"], message: "b" });
		});
		const result = parseWith(fields, {}, { fieldErrors: true });
		expect(result.ok).toBe(false);
		if (result.ok) return;
		const errors = result.body.fieldErrors ?? {};
		expect(Object.keys(errors).sort()).toEqual(["__proto__", "toString"]);
		expect(errors.toString).toBe("a");
		expect(errors["__proto__"]).toBe("b");
		expect(Object.getPrototypeOf(errors)).toBe(Object.prototype);
	});

	it("omits fieldErrors when issues have no field path", () => {
		const result = parseWith(z.string({ error: "bad" }), 1, {
			fieldErrors: true,
		});
		expect(result).toEqual({ ok: false, body: { error: "bad" } });
	});
});

function mockRes() {
	const json = vi.fn();
	const status = vi.fn(() => ({ json }));
	return { res: { status } as never, status, json };
}

describe("sendValidationError", () => {
	it("replies 400 with the body", () => {
		const { res, status, json } = mockRes();
		sendValidationError(res, { error: "x" });
		expect(status).toHaveBeenCalledWith(400);
		expect(json).toHaveBeenCalledWith({ error: "x" });
	});
});
