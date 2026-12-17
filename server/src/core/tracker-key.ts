/**
 * Tracker key prefix derivation — keep in sync with client workspaceInitials.
 * @see client/src/shared/workspaceSwitcher.ts
 */

/**
 * Select the source characters first, then uppercase. Uppercase can grow
 * (`ß` → `SS`), so the result is clamped to the parser alphabet afterwards.
 */
function clampPrefix(raw: string): string {
	const cleaned = raw
		.toUpperCase()
		.replace(/[^A-Z0-9?]/g, "")
		.slice(0, 2);
	return cleaned.length > 0 ? cleaned : "?";
}

export function derivePrefix(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "?";
	const raw =
		parts.length === 1
			? parts[0]!.slice(0, 2)
			: `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`;
	return clampPrefix(raw);
}

const KEY_PATTERN = /^([A-Z0-9?]{1,2})-(\d+)$/;

export function formatKey(prefix: string, keyNumber: number): string {
	return `${prefix}-${keyNumber}`;
}

/** A card's display key, or null when it has no key number or workspace name. */
export function formatCardKey(
	workspaceName: string | null | undefined,
	keyNumber: number | null | undefined,
): string | null {
	if (keyNumber == null || workspaceName == null) return null;
	return formatKey(derivePrefix(workspaceName), keyNumber);
}

export function parseKeyFromUrl(
	key: string,
): { prefix: string; keyNumber: number } | null {
	const match = KEY_PATTERN.exec(key);
	if (!match) return null;
	return { prefix: match[1], keyNumber: Number(match[2]) };
}
