/** Icons offered before the user types (filtered to names this build has). */
export const STARTER_ICON_NAMES = [
	"folder",
	"rocket",
	"star",
	"flag",
	"target",
	"calendar",
	"briefcase",
	"book-open",
	"code",
	"palette",
	"megaphone",
	"heart",
	"lightbulb",
	"shield",
	"globe",
	"users",
	"chart-line",
	"package",
	"wrench",
	"graduation-cap",
	"shopping-cart",
	"music",
	"camera",
	"map",
] as const;

/** Lowercase, trim, and join words with single hyphens (`Calendar Days` → `calendar-days`). */
export function normalizeIconQuery(query: string): string {
	return query
		.trim()
		.toLowerCase()
		.replace(/[\s_-]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

/** Names containing the normalized query, capped at `limit`, with the full match count. */
export function filterIconNames<T extends string>(
	names: readonly T[],
	query: string,
	limit = 48,
): { results: T[]; total: number } {
	const needle = normalizeIconQuery(query);
	if (!needle) return { results: [], total: 0 };
	const matches = names.filter((name) => name.includes(needle));
	return { results: matches.slice(0, limit), total: matches.length };
}

/** Human-readable form of a kebab-case icon name. */
export function iconLabel(name: string): string {
	return name.replaceAll("-", " ");
}
