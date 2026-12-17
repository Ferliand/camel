import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from "react";
import { CompactLevelProvider } from "./CompactLevelProvider";
import { SettingsModal, type SettingsSectionId } from "./SettingsModal";

export type { SettingsSectionId };

interface SettingsModalApi {
	isOpen: boolean;
	openSettings: (
		section?: SettingsSectionId,
		opts?: {
			focusInvite?: boolean;
			/** Focus target on close when the opener itself unmounts. */
			returnFocusTo?: HTMLElement | null;
		},
	) => void;
	closeSettings: () => void;
}

// No-op default so components rendered outside AppLayout (isolated tests)
// still mount; AppLayout always provides the real context.
const SettingsModalContext = createContext<SettingsModalApi>({
	isOpen: false,
	openSettings: () => undefined,
	closeSettings: () => undefined,
});

/**
 * Holds the Settings dialog's open state outside the router, so opening it
 * never remounts or refetches the view underneath (#325).
 */
export function SettingsModalProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<{
		section: SettingsSectionId;
		focusInvite: boolean;
	} | null>(null);
	const openerRef = useRef<HTMLElement | null>(null);

	const openSettings = useCallback<SettingsModalApi["openSettings"]>(
		(section = "profile", opts) => {
			// Read before the dialog mounts and moves focus into itself.
			const active = document.activeElement;
			openerRef.current =
				opts?.returnFocusTo ?? (active instanceof HTMLElement ? active : null);
			setState({
				section: opts?.focusInvite ? "members" : section,
				focusInvite: Boolean(opts?.focusInvite),
			});
		},
		[],
	);

	const closeSettings = useCallback(() => {
		setState(null);
		const opener = openerRef.current;
		openerRef.current = null;
		if (opener?.isConnected) opener.focus();
	}, []);

	const value = useMemo(
		() => ({ isOpen: state !== null, openSettings, closeSettings }),
		[state, openSettings, closeSettings],
	);

	return (
		<CompactLevelProvider>
			<SettingsModalContext.Provider value={value}>
				{children}
				{state && (
					<SettingsModal
						section={state.section}
						focusInvite={state.focusInvite}
						onSectionChange={(section) =>
							setState({ section, focusInvite: false })
						}
						onClose={closeSettings}
					/>
				)}
			</SettingsModalContext.Provider>
		</CompactLevelProvider>
	);
}

export function useSettingsModal(): SettingsModalApi {
	return useContext(SettingsModalContext);
}
