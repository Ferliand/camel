import { useEffect, useRef } from "react";

function focusSelectedTab(main: HTMLElement) {
	main
		.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
		?.focus({ preventScroll: true });
}

export function useMessageDetailNavigation(cardId: string | undefined) {
	const paneRef = useRef<HTMLDivElement>(null);
	const previousCardId = useRef<string | undefined>(undefined);
	const openCardId = useRef<string | undefined>(undefined);
	const savedScrollTop = useRef(0);
	const restoredRow = useRef<HTMLElement | null>(null);
	const onListClickCapture = (event: React.MouseEvent<HTMLElement>) => {
		const target = event.target;
		if (!(target instanceof Element)) return;
		const row = target.closest<HTMLAnchorElement>("a[data-thread-row]");
		if (!row) return;
		savedScrollTop.current = row.closest("main")?.scrollTop ?? 0;
	};

	useEffect(() => {
		const wasOpen = previousCardId.current !== undefined;
		const isOpen = cardId !== undefined;
		if (
			typeof window.matchMedia !== "function" ||
			window.matchMedia("(min-width: 48rem)").matches
		)
			return;
		const main = paneRef.current?.closest("main");
		if (isOpen && !wasOpen && main) {
			openCardId.current = cardId;
			restoredRow.current = null;
			main.scrollTop = 0;
			paneRef.current?.focus({ preventScroll: true });
		} else if (!isOpen && wasOpen && main) {
			main.scrollTop = savedScrollTop.current;
			const row = main.querySelector<HTMLAnchorElement>(
				`[data-thread-row="${openCardId.current ?? ""}"]`,
			);
			restoredRow.current = row;
			if (row) row.focus({ preventScroll: true });
			else focusSelectedTab(main);
		}
		previousCardId.current = cardId;
	}, [cardId]);

	// The Unread tab drops a read row, possibly after Back already focused it.
	useEffect(() => {
		const row = restoredRow.current;
		if (!row || row.isConnected) return;
		restoredRow.current = null;
		const main = paneRef.current?.closest("main");
		const focused = document.activeElement;
		if (main && (focused === null || focused === document.body))
			focusSelectedTab(main);
	});

	return { paneRef, onListClickCapture };
}
