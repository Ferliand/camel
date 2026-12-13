import { useEffect, useState } from "react";
import { localDateInTimezone } from "../../shared/workspaceDates";

const CLOCK_CHECK_MS = 60_000;

/**
 * Workspace-local today (YYYY-MM-DD). While `live`, it is re-read every
 * minute and when the tab becomes visible, so an open Board crosses midnight.
 */
export function useWorkspaceToday(
	timezone: string | null | undefined,
	live: boolean,
): string | null {
	const read = () => localDateInTimezone(new Date(), timezone);
	const [today, setToday] = useState(read);
	const current = read();
	// A timezone change re-reads on render; the clock covers time passing.
	if (current !== today) setToday(current);

	useEffect(() => {
		if (!live) return;
		const check = () => setToday(localDateInTimezone(new Date(), timezone));
		const timer = setInterval(check, CLOCK_CHECK_MS);
		document.addEventListener("visibilitychange", check);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", check);
		};
	}, [live, timezone]);

	return current;
}
