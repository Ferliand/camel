export type ThemeId = "pastel" | "apple";
export type ColorMode = "light" | "dark" | "system";
export interface Appearance {
	theme: ThemeId;
	mode: ColorMode;
}
const fallback: Appearance = { theme: "pastel", mode: "light" };

function themeKey(userId: number) {
	return `camel:theme:${userId}`;
}

export function readTheme(userId: number): Appearance {
	try {
		const raw = window.localStorage.getItem(themeKey(userId));
		if (!raw || raw === "pastel") return fallback;
		if (raw === "dark") return { theme: "pastel", mode: "dark" };
		if (raw === "apple") return { theme: "apple", mode: "light" };
		const value = JSON.parse(raw);
		if (
			(value?.theme === "pastel" || value?.theme === "apple") &&
			(value.mode === "light" ||
				value.mode === "dark" ||
				value.mode === "system")
		) {
			return { theme: value.theme, mode: value.mode };
		}
	} catch {
		// Storage may be blocked or contain malformed JSON.
	}
	return fallback;
}

export function saveTheme(userId: number, appearance: Appearance) {
	try {
		window.localStorage.setItem(themeKey(userId), JSON.stringify(appearance));
	} catch {
		// Keep the active choice in memory for the current session.
	}
}
