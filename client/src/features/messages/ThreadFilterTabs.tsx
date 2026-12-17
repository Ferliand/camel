import { type KeyboardEvent, useRef } from "react";
import type { ThreadFilter } from "./useThreads";

const ORDER: readonly ThreadFilter[] = ["all", "mentions", "unread"];
const LABELS: Record<ThreadFilter, string> = {
	all: "All",
	mentions: "Mentions",
	unread: "Unread",
};

export function ThreadFilterTabs({
	filter,
	onChange,
}: {
	filter: ThreadFilter;
	onChange: (filter: ThreadFilter) => void;
}) {
	const tabs = useRef<Partial<Record<ThreadFilter, HTMLButtonElement | null>>>(
		{},
	);
	const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const index = ORDER.indexOf(filter);
		let next: ThreadFilter | undefined;
		if (event.key === "ArrowRight") next = ORDER[(index + 1) % ORDER.length];
		else if (event.key === "ArrowLeft")
			next = ORDER[(index - 1 + ORDER.length) % ORDER.length];
		else if (event.key === "Home") next = ORDER[0];
		else if (event.key === "End") next = ORDER[ORDER.length - 1];
		if (!next) return;
		event.preventDefault();
		onChange(next);
		tabs.current[next]?.focus();
	};
	return (
		<div
			role="tablist"
			aria-label="Filter conversations"
			onKeyDown={keyDown}
			className="inline-flex rounded-full bg-neutral-100 p-1"
		>
			{ORDER.map((value) => (
				<button
					key={value}
					ref={(node) => {
						tabs.current[value] = node;
					}}
					type="button"
					role="tab"
					id={`messages-tab-${value}`}
					aria-controls="messages-panel"
					aria-selected={filter === value}
					tabIndex={filter === value ? 0 : -1}
					onClick={() => onChange(value)}
					className={`any-pointer-coarse:min-h-11 min-h-9 rounded-full px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${filter === value ? "bg-white font-medium text-neutral-900 shadow-sm" : "text-neutral-600 hover:text-neutral-900"}`}
				>
					{LABELS[value]}
				</button>
			))}
		</div>
	);
}
