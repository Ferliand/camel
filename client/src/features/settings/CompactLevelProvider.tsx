import {
	createContext,
	type ReactNode,
	useContext,
	useMemo,
	useState,
} from "react";
import { useWorkspace } from "../../shared/WorkspaceContext";

export const compactLevels = ["Low", "Medium", "High"] as const;
type CompactLevel = (typeof compactLevels)[number];

const CompactContext = createContext<{
	level: CompactLevel;
	setLevel?: (value: CompactLevel) => void;
}>({ level: "Low" });

export function useCompactLevel() {
	return useContext(CompactContext);
}

function readLevel(key: string): CompactLevel {
	try {
		const stored = localStorage.getItem(key);
		if (stored === "Medium" || stored === "High") return stored;
	} catch {
		// Storage can be unavailable in private browsing.
	}
	return "Low";
}

export function CompactLevelProvider({ children }: { children: ReactNode }) {
	const { user, activeWorkspaceId } = useWorkspace();
	const key =
		user && activeWorkspaceId != null
			? `camel:compact:${user.id}:${activeWorkspaceId}`
			: null;
	const [choices, setChoices] = useState<Record<string, CompactLevel>>({});
	const value = useMemo(() => {
		if (!key) return { level: "Low" as const };
		return {
			level: choices[key] ?? readLevel(key),
			setLevel(level: CompactLevel) {
				setChoices((previous) => ({ ...previous, [key]: level }));
				try {
					localStorage.setItem(key, level);
				} catch {
					// Keep the in-memory selection for this session.
				}
			},
		};
	}, [key, choices]);
	return (
		<CompactContext.Provider value={value}>{children}</CompactContext.Provider>
	);
}
