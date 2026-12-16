export type ThemeId = "pastel" | "dark" | "apple";

function themeKey(userId: number) {
	return `camel:theme:${userId}`;
}

export function readTheme(userId: number): ThemeId {
	try {
		const value = window.localStorage.getItem(themeKey(userId));
		return value === "dark" || value === "apple" ? value : "pastel";
	} catch {
		return "pastel";
	}
}

export function saveTheme(userId: number, theme: ThemeId): ThemeId {
	try {
		window.localStorage.setItem(themeKey(userId), theme);
		return theme;
	} catch {
		return "pastel";
	}
}
