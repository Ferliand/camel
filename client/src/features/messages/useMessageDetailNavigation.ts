import { useEffect, useRef } from "react";

export function useMessageDetailNavigation(cardId: string | undefined) {
	const paneRef = useRef<HTMLDivElement>(null);
	const previousCardId = useRef<string | undefined>(undefined);
	const openCardId = useRef<string | undefined>(undefined);
	const savedScrollTop = useRef(0);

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
			savedScrollTop.current = main.scrollTop;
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

	return paneRef;
}
