import {
	createContext,
	type ReactNode,
	useContext,
	useLayoutEffect,
	useState,
} from "react";
import {
	type ColorMode,
	readTheme,
	saveTheme,
	type ThemeId,
} from "./themePreference";

interface ThemeValue {
	theme: ThemeId;
	mode: ColorMode;
	setMode: (mode: ColorMode) => void;
	setTheme: (theme: ThemeId) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function useTheme() {
	const value = useContext(ThemeContext);
	if (!value) throw new Error("useTheme requires ThemeProvider");
	return value;
}

export function ThemeProvider({
	userId,
	children,
}: {
	userId: number;
	children: ReactNode;
}) {
	const [appearance, setActive] = useState(() => readTheme(userId));
	const { theme, mode } = appearance;
	useLayoutEffect(() => saveTheme(userId, appearance), [userId, appearance]);
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.dataset.theme = theme;
		return () => {
			delete root.dataset.theme;
		};
	}, [theme]);

	function setTheme(next: ThemeId) {
		setActive((prev) => ({ ...prev, theme: next }));
	}
	function setMode(next: ColorMode) {
		setActive((prev) => ({ ...prev, mode: next }));
	}

	return (
		<ThemeContext.Provider value={{ theme, setTheme, mode, setMode }}>
			{children}
		</ThemeContext.Provider>
	);
}
