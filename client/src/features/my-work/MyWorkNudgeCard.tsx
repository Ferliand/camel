import { useState } from "react";
import { Link } from "react-router";
import { CamelMascot } from "./CamelMascot";
import { useMyWorkNudge } from "./MyWorkCount";
import { localDateKey, nudgeCopy } from "./nudgeCopy";

/** Browser-local date (YYYY-MM-DD) on which the person chose "Not now". */
export const DISMISS_KEY = "camel.nudge.dismissedOn";

function readDismissed(): string | null {
	try {
		return localStorage.getItem(DISMISS_KEY);
	} catch {
		return null;
	}
}

/** Sidebar nudge: the Camel plus one line on what's due, linking to My Work. */
export function MyWorkNudgeCard() {
	const { count, nudge } = useMyWorkNudge();
	const [dismissedOn, setDismissedOn] = useState(readDismissed);
	const today = localDateKey();
	const copy = nudgeCopy(count, nudge, today);
	if (copy === null || dismissedOn === today) return null;

	const dismiss = () => {
		try {
			localStorage.setItem(DISMISS_KEY, today);
		} catch {
			// Private mode: hide for this session only.
		}
		setDismissedOn(today);
	};

	return (
		<section
			aria-label="Your week"
			className="rounded-lg border border-line bg-surface p-3 shadow-sm"
		>
			<Link
				to="/my-work"
				className="flex items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
			>
				<CamelMascot className="h-12 w-12 shrink-0" />
				<p className="text-sm leading-snug text-strong">{copy}</p>
			</Link>
			<button
				type="button"
				onClick={dismiss}
				className="mt-2 font-medium text-muted hover:text-body text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
			>
				Not now
			</button>
		</section>
	);
}
