import { Check, Plus } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import type { Workspace } from "../../types";
import { WorkspaceAvatar } from "./WorkspaceSwitcher";

/** The selected option, else the first: where keyboard focus enters the list. */
export function focusSelectedWorkspaceOption(listboxId: string) {
	const list = document.getElementById(listboxId);
	const target =
		list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]') ??
		list?.querySelector<HTMLElement>('[role="option"]');
	target?.focus();
}

/** Arrow keys, Home and End move focus between options; Enter/Space click. */
function moveOptionFocus(event: KeyboardEvent<HTMLDivElement>) {
	const options = Array.from(
		event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'),
	);
	const index = options.indexOf(document.activeElement as HTMLElement);
	const last = options.length - 1;
	const next: Record<string, number> = {
		ArrowDown: Math.min(index + 1, last),
		ArrowUp: Math.max(index - 1, 0),
		Home: 0,
		End: last,
	};
	if (!(event.key in next)) return;
	event.preventDefault();
	options[next[event.key]]?.focus();
}

export function WorkspacePickerMenu({
	listboxId,
	workspaces,
	activeWorkspaceId,
	onSelect,
	onCreate,
}: {
	listboxId: string;
	workspaces: Workspace[];
	activeWorkspaceId: number | null;
	onSelect: (id: number) => void;
	onCreate: () => void;
}) {
	const mounted = useRef(false);
	useEffect(() => {
		if (mounted.current) return;
		mounted.current = true;
		focusSelectedWorkspaceOption(listboxId);
	}, [listboxId]);

	return (
		<div className="absolute bottom-full left-0 z-50 mb-1 w-64 max-w-[calc(100vw-16px)] rounded-md border border-line bg-elevated py-1 shadow-lg">
			<div
				id={listboxId}
				role="listbox"
				aria-label="Workspaces"
				onKeyDown={moveOptionFocus}
			>
				{workspaces.map((ws) => (
					<button
						key={ws.id}
						type="button"
						role="option"
						tabIndex={-1}
						aria-selected={ws.id === activeWorkspaceId}
						onClick={() => onSelect(ws.id)}
						className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
							ws.id === activeWorkspaceId
								? "bg-selected font-medium text-selected-text"
								: "text-label hover:bg-subtle"
						}`}
					>
						<WorkspaceAvatar workspace={ws} />
						<span className="min-w-0 flex-1 break-words pt-0.5">{ws.name}</span>
						{ws.id === activeWorkspaceId && (
							<Check size={14} className="mt-1 shrink-0" aria-hidden />
						)}
					</button>
				))}
			</div>
			<div className="my-1 border-t border-line" />
			<button
				type="button"
				onClick={onCreate}
				className="flex w-full items-center gap-2 px-3 py-2 text-sm font-medium text-link hover:bg-selected hover:text-link-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
			>
				<Plus size={16} aria-hidden />
				Create workspace
			</button>
		</div>
	);
}
