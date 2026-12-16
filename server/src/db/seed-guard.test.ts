import { describe, expect, it } from "vitest";
import { assertSeedAllowed, demoUserValues } from "./seed-guard.js";

const LOCAL_URL = "postgres://camel:camel@localhost:55432/camel_kanban";

describe("assertSeedAllowed", () => {
	it.each([
		"production",
		"container-production",
	])("refuses NODE_ENV=%s", (NODE_ENV) => {
		expect(() =>
			assertSeedAllowed({ NODE_ENV, DATABASE_URL: LOCAL_URL }),
		).toThrow(/production/);
	});

	it.each([
		undefined,
		"development",
		"test",
	])("allows NODE_ENV=%s on a local database", (NODE_ENV) => {
		expect(() =>
			assertSeedAllowed({ NODE_ENV, DATABASE_URL: LOCAL_URL }),
		).not.toThrow();
	});

	it.each([
		"postgres://camel:camel@127.0.0.1:5432/camel_kanban",
		"postgres://camel:camel@[::1]:5432/camel_kanban",
		"postgres://camel:camel@db.localhost:5432/camel_kanban",
	])("allows the local database %s", (DATABASE_URL) => {
		expect(() => assertSeedAllowed({ DATABASE_URL })).not.toThrow();
	});

	it.each([
		"postgres://camel:secret@db:5432/camel_kanban",
		"postgres://camel:secret@10.0.0.5:5432/camel_kanban",
		"postgres://camel:secret@camel.example.com:5432/camel_kanban",
	])("refuses the non-local database %s", (DATABASE_URL) => {
		expect(() => assertSeedAllowed({ DATABASE_URL })).toThrow(
			/ALLOW_REMOTE_SEED=1/,
		);
	});

	it("allows a non-local database only with ALLOW_REMOTE_SEED=1", () => {
		const DATABASE_URL = "postgres://camel:secret@db:5432/camel_kanban";
		expect(() =>
			assertSeedAllowed({ DATABASE_URL, ALLOW_REMOTE_SEED: "1" }),
		).not.toThrow();
	});

	it("still refuses production even with ALLOW_REMOTE_SEED=1", () => {
		expect(() =>
			assertSeedAllowed({
				NODE_ENV: "production",
				DATABASE_URL: LOCAL_URL,
				ALLOW_REMOTE_SEED: "1",
			}),
		).toThrow(/production/);
	});

	it("refuses a missing or unparsable DATABASE_URL", () => {
		expect(() => assertSeedAllowed({})).toThrow();
		expect(() => assertSeedAllowed({ DATABASE_URL: "not a url" })).toThrow();
	});
});

describe("demoUserValues", () => {
	it("creates a verified demo user with the given hash", () => {
		const values = demoUserValues("hash");
		expect(values.username).toBe("demo");
		expect(values.email_verified).toBe(true);
		expect(values.password_hash).toBe("hash");
	});
});
