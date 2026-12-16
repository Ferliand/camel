import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

// Only summarize the original seed copy. A workspace's own wording takes priority.
const summaries = new Map([
	[
		"Anything the team might do. No commitment yet.",
		"Ideas under consideration",
	],
	[
		"Refined and ready to start. Pull from the top.",
		"Ready to start, top card first",
	],
	[
		"Actively being worked on. One owner per card.",
		"Active work, one owner per card",
	],
	["Merged, deployed, or otherwise finished.", "Completed work"],
]);

export function ColumnPolicy({ policy }: { policy: string }) {
	const summary = summaries.get(policy);

	const containerRef = useRef<HTMLDivElement>(null);
	const line = useRef<HTMLSpanElement>(null);
	const [overflow, setOverflow] = useState(false);
	const [expanded, setExpanded] = useState(false);

	useLayoutEffect(() => {
		const container = containerRef.current;
		if (!container || summary || expanded) return;
		const measure = () =>
			setOverflow((line.current?.scrollWidth ?? 0) > container.clientWidth);
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(container);
		return () => observer.disconnect();
	}, [summary, expanded]);

	const lineText = (
		<span
			ref={line}
			className={
				expanded
					? "block min-w-0 whitespace-pre-wrap break-words"
					: "block min-w-0 truncate"
			}
		>
			{expanded ? policy : (summary ?? policy)}
		</span>
	);
	return (
		<div
			ref={containerRef}
			className="mx-1 mt-0.5 text-sm leading-6 text-neutral-700"
		>
			{!summary && !overflow ? (
				lineText
			) : (
				<button
					type="button"
					aria-label={
						expanded ? "Collapse column policy" : "Show full column policy"
					}
					aria-expanded={expanded}
					title={policy}
					onClick={() => setExpanded(!expanded)}
					className="flex w-full cursor-pointer items-start justify-between gap-1 rounded-sm text-left text-sm leading-6 text-neutral-700 hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-primary-600"
				>
					{lineText}
					<ChevronDown
						size={14}
						aria-hidden
						className={
							expanded ? "mt-1.5 shrink-0 rotate-180" : "mt-1.5 shrink-0"
						}
					/>
				</button>
			)}
		</div>
	);
}
