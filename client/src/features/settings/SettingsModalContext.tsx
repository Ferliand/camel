import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from "react";
import { SettingsModal, type SettingsSectionId } from "./SettingsModal";

export type { SettingsSectionId };

interface SettingsModalApi {
	isOpen: boolean;
	openSettings: (
		section?: SettingsSectionId,
		opts?: { focusInvite?: boolean },
	) => void;
	closeSettings: () => void;
}

const SettingsModalContext = createContext<SettingsModalApi | null>(null);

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
			openerRef.current = active instanceof HTMLElement ? active : null;
			setState({ section, focusInvite: Boolean(opts?.focusInvite) });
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
	);
}

export function useSettingsModal(): SettingsModalApi {
	const ctx = useContext(SettingsModalContext);
	if (!ctx) {
		throw new Error(
			"useSettingsModal must be used inside SettingsModalProvider",
		);
	}
	return ctx;
}
