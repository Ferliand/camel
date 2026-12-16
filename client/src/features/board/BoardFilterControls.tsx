import { CalendarClock, Check, ListFilter } from "lucide-react";
import {
	type FocusEvent,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import {
	type AnchoredPopoverCloseReason,
	useAnchoredPopover,
} from "../../shared/useAnchoredPopover";
import { FilterChipGroup, filterChipClass } from "./BoardFilterChips";
import type { BoardCardFilters } from "./boardCardFilters";
import { useBoardFilterOptions } from "./useBoardFilterOptions";

const PANEL_WIDTH = 384;
const PANEL_HEIGHT = 360;

type IdKey = "labelId" | "assigneeId" | "projectId";

/** How many filters are set, for the trigger's count. */
function activeBoardFilterCount(filters: BoardCardFilters): number {
	return (
		(filters.labelId !== null ? 1 : 0) +
		(filters.assigneeId !== null ? 1 : 0) +
		(filters.projectId !== null ? 1 : 0) +
		(filters.dueThisWeek ? 1 : 0)
	);
}

/** One text colour per state: an active filter wins, then the open panel. */
function triggerTone(open: boolean, count: number): string {
	const fill = open ? "bg-selected" : "";
	if (count > 0) return `${fill} text-selected-strong`;
	if (open) return `${fill} text-body`;
	return "text-muted hover:text-ink";
}

/**
 * The Board toolbar's card filters (#283), behind one "Filters" trigger so the
 * toolbar stays quiet; the active ones still show as badges below it.
 */
export function BoardFilterControls({
	filters,
	onChange,
	triggerRef,
	renderSavedViews,
}: {
	filters: BoardCardFilters;
	onChange: (filters: BoardCardFilters) => void;
	/** The trigger; focus lands here after the active filters are cleared. */
	triggerRef: RefObject<HTMLButtonElement | null>;
	renderSavedViews?: (close: () => void) => ReactNode;
}) {
	const options = useBoardFilterOptions();
	const [open, setOpen] = useState(false);
	const panelRef = useRef<HTMLDivElement>(null);
	const panelId = useId();
	const count = activeBoardFilterCount(filters);
	const set = (key: IdKey) => (value: number | null) =>
		onChange({ ...filters, [key]: value });

	const handleClose = useCallback(
		(reason: AnchoredPopoverCloseReason) => {
			setOpen(false);
			if (reason === "escape")
				triggerRef.current?.focus({ preventScroll: true });
		},
		[triggerRef],
	);
	const style = useAnchoredPopover({
		open,
		anchorRef: triggerRef,
		popoverRef: panelRef,
		onClose: handleClose,
		fallbackWidth: PANEL_WIDTH,
		fallbackHeight: PANEL_HEIGHT,
	});

	// The panel is hidden until the hook has placed it, so focus on the next
	// frame — and only if nothing else took focus in the meantime.
	useEffect(() => {
		if (!open) return;
		const frame = requestAnimationFrame(() => {
			const active = document.activeElement;
			if (active !== triggerRef.current && active !== document.body) return;
			panelRef.current?.querySelector("button")?.focus();
		});
		return () => cancelAnimationFrame(frame);
	}, [open, triggerRef]);

	// Tabbing out closes; a null target (window blur, a click on padding) does not.
	const onBlur = (event: FocusEvent<HTMLDivElement>) => {
		const next = event.relatedTarget;
		if (next instanceof Node && !event.currentTarget.contains(next))
			setOpen(false);
	};

	return (
		<div className="relative" onBlur={onBlur}>
			<button
				ref={triggerRef}
				type="button"
				aria-label={count > 0 ? `Filters, ${count} active` : "Filters"}
				aria-expanded={open}
				aria-controls={open ? panelId : undefined}
				onClick={() => setOpen((value) => !value)}
				className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-sm font-semibold transition-[scale,background-color,color] duration-150 ease-out hover:bg-body/5 focus-visible:outline-2 focus-visible:outline-focus active:scale-[.97] motion-reduce:transition-none ${triggerTone(open, count)}`}
			>
				<ListFilter size={14} aria-hidden />
				Filters
				{count > 0 && (
					<span
						aria-hidden
						className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-selected px-1.5 text-xs font-bold text-selected-text"
					>
						{count}
					</span>
				)}
			</button>
			{open && (
				<div
					ref={panelRef}
					id={panelId}
					role="group"
					aria-label="Filter cards"
					style={style}
					className="flex max-h-[calc(100vh-16px)] w-96 max-w-[calc(100vw-16px)] flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-elevated p-3 shadow-lg transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-[.97] starting:opacity-0 motion-reduce:transition-none"
				>
					<button
						type="button"
						aria-pressed={filters.dueThisWeek}
						onClick={() =>
							onChange({ ...filters, dueThisWeek: !filters.dueThisWeek })
						}
						className={`${filterChipClass(filters.dueThisWeek)} self-start px-2.5`}
					>
						<CalendarClock size={14} className="shrink-0" aria-hidden />
						Due this week
						{filters.dueThisWeek && (
							<Check size={13} className="shrink-0" aria-hidden />
						)}
					</button>
					<FilterChipGroup
						heading="Label"
						emptyText="No labels yet."
						kind="label"
						options={options.label}
						value={filters.labelId}
						onChange={set("labelId")}
					/>
					<FilterChipGroup
						heading="Assignee"
						emptyText="No members yet."
						kind="assignee"
						options={options.assignee}
						value={filters.assigneeId}
						onChange={set("assigneeId")}
					/>
					<FilterChipGroup
						heading="Project"
						emptyText="No projects yet."
						kind="project"
						options={options.project}
						value={filters.projectId}
						onChange={set("projectId")}
					/>
					{renderSavedViews?.(() => handleClose("escape"))}
				</div>
			)}
		</div>
	);
}
