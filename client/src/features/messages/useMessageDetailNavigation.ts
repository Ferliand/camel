import { useEffect, useRef } from "react";

export function useMessageDetailNavigation(cardId: string | undefined) {
	const paneRef = useRef<HTMLDivElement>(null);
	const previousCardId = useRef<string | undefined>(undefined);
	const openCardId = useRef<string | undefined>(undefined);
	const savedScrollTop = useRef(0);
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
			main.scrollTop = 0;
			paneRef.current?.focus({ preventScroll: true });
		} else if (!isOpen && wasOpen && main) {
			main.scrollTop = savedScrollTop.current;
			const row = main.querySelector<HTMLAnchorElement>(
				`[data-thread-row="${openCardId.current ?? ""}"]`,
			);
			row?.focus({ preventScroll: true });
		}
		previousCardId.current = cardId;
	}, [cardId]);

	return { paneRef, onListClickCapture };
}
