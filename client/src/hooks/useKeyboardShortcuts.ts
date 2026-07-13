import { useCallback, useEffect } from "react";

interface ShortcutHandlers {
	onNewCard?: () => void;
	onFocusSearch?: () => void;
	onClosePanel?: () => void;
	onNavigateUp?: () => void;
	onNavigateDown?: () => void;
	onOpenSelected?: () => void;
	onShowHelp?: () => void;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
	const handleKeyDown = useCallback(
		(e: KeyboardEvent) => {
			// Don't trigger shortcuts when typing in inputs
			const target = e.target as HTMLElement;
			if (
				target.tagName === "INPUT" ||
				target.tagName === "TEXTAREA" ||
				target.tagName === "SELECT" ||
				target.isContentEditable
			) {
				// Allow Escape even in inputs
				if (e.key === "Escape") {
					handlers.onClosePanel?.();
				}
				return;
			}

			// Don't trigger if modifier keys are held (except Shift for ?)
			if (e.ctrlKey || e.metaKey || e.altKey) {
				return;
			}

			switch (e.key) {
				case "n":
				case "N":
					e.preventDefault();
					handlers.onNewCard?.();
					break;
				case "/":
					e.preventDefault();
					handlers.onFocusSearch?.();
					break;
				case "Escape":
					e.preventDefault();
					handlers.onClosePanel?.();
					break;
				case "j":
				case "J":
					e.preventDefault();
					handlers.onNavigateDown?.();
					break;
				case "k":
				case "K":
					e.preventDefault();
					handlers.onNavigateUp?.();
					break;
				case "Enter":
					e.preventDefault();
					handlers.onOpenSelected?.();
					break;
				case "?":
					e.preventDefault();
					handlers.onShowHelp?.();
					break;
			}
		},
		[handlers],
	);

	useEffect(() => {
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [handleKeyDown]);
}

// List of shortcuts for the help dialog
export const SHORTCUTS = [
	{ key: "N", description: "New card" },
	{ key: "/", description: "Focus search" },
	{ key: "Esc", description: "Close panel" },
	{ key: "J", description: "Navigate down" },
	{ key: "K", description: "Navigate up" },
	{ key: "Enter", description: "Open selected card" },
	{ key: "?", description: "Show this help" },
];
