import type { ScratchSchema } from "./scratch-schema-test-support.js";

// biome-ignore lint/suspicious/noExplicitAny: test helper returns loosely typed rows
export async function rows<T = Record<string, any>>(
	s: ScratchSchema,
	sql: string,
	values: unknown[] = [],
): Promise<T[]> {
	return (await s.client.query(sql, values)).rows as T[];
}
