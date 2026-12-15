import {
	createContext,
	type ReactNode,
	useContext,
	useLayoutEffect,
	useState,
} from "react";
import { readTheme, saveTheme, type ThemeId } from "./themePreference";

interface ThemeValue {
	theme: ThemeId;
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
	const [theme, setActive] = useState(() => readTheme(userId));
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.dataset.theme = theme;
		return () => {
			delete root.dataset.theme;
		};
	}, [theme]);

	function setTheme(next: ThemeId) {
		setActive(saveTheme(userId, next));
	}

	return (
		<ThemeContext.Provider value={{ theme, setTheme }}>
			{children}
		</ThemeContext.Provider>
	);
}
