import { describe, expect, it } from "vitest";
import { parseWith } from "../../validators/http.js";
import {
	DEFAULT_THREAD_LIMIT,
	MAX_THREAD_LIMIT,
	threadsQuery,
} from "./threads-schemas.js";

describe("threadsQuery", () => {
	it("defaults the limit and leaves the cursor empty", () => {
		expect(parseWith(threadsQuery, {})).toEqual({
			ok: true,
			data: { limit: DEFAULT_THREAD_LIMIT, cursor: undefined },
		});
	});

	it("accepts digit strings within range", () => {
		expect(
			parseWith(threadsQuery, { limit: String(MAX_THREAD_LIMIT), cursor: "9" }),
		).toEqual({ ok: true, data: { limit: MAX_THREAD_LIMIT, cursor: 9 } });
		expect(parseWith(threadsQuery, { cursor: "2147483647" })).toMatchObject({
			ok: true,
			data: { cursor: 2147483647 },
		});
	});

	it.each([
		["limit", "0"],
		["limit", String(MAX_THREAD_LIMIT + 1)],
		["limit", "abc"],
		["limit", "-1"],
		["limit", "1.5"],
		["cursor", "0"],
		["cursor", "2147483648"],
		["cursor", "x"],
	])("rejects %s=%s with a string error", (field, value) => {
		const result = parseWith(threadsQuery, { [field]: value });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(typeof result.body.error).toBe("string");
	});

	it("rejects repeated query params", () => {
		expect(parseWith(threadsQuery, { limit: ["5", "6"] }).ok).toBe(false);
	});
});
