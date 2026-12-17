/** Code points kept in a thread's latest-comment excerpt (matches notifications). */
export const EXCERPT_LENGTH = 200;

/** One-line preview of a comment body: whitespace collapsed, code-point safe. */
export function threadExcerpt(body: string): string {
	const flat = body.replace(/\s+/g, " ").trim();
	return Array.from(flat).slice(0, EXCERPT_LENGTH).join("");
}
