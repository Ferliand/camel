import { z } from "zod";

export const DEFAULT_THREAD_LIMIT = 30;
export const MAX_THREAD_LIMIT = 50;
/** Comment ids are SERIAL (int4); a larger cursor would overflow in Postgres. */
const MAX_CURSOR = 2_147_483_647;

const CURSOR_MESSAGE = "cursor must be a positive integer";
const LIMIT_MESSAGE = `limit must be an integer from 1 to ${MAX_THREAD_LIMIT}`;

function boundedInt(message: string, max: number) {
	return z
		.string({ error: message })
		.regex(/^\d+$/, { error: message })
		.transform(Number)
		.refine((value) => value >= 1 && value <= max, { error: message });
}

/** `GET /messages/threads` query: `cursor` is the last seen thread's latest comment id. */
export const threadsQuery = z.object({
	cursor: boundedInt(CURSOR_MESSAGE, MAX_CURSOR).optional(),
	limit: boundedInt(LIMIT_MESSAGE, MAX_THREAD_LIMIT).default(
		DEFAULT_THREAD_LIMIT,
	),
	filter: z.enum(["all", "mentions", "unread"]).default("all"),
});

export type ThreadsQuery = z.output<typeof threadsQuery>;
