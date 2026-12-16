import { useDroppable } from "@dnd-kit/core";
import {
	SortableContext,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
	Check,
	Circle,
	PanelLeftClose,
	PanelLeftOpen,
	Settings2,
} from "lucide-react";
import { memo, useId, useMemo, useRef, useState } from "react";
import type { BoardCreatePayload } from "../../shared/taskCreateContracts";
import type { Card, Column } from "../../types";
import { wipStatus } from "../../types";
import AddCard from "./AddCard";
import type { ColumnPatch } from "./boardTypes";
import { CamelScrollTrack } from "./CamelScrollTrack";
import CardView, { type CardSaveHandler } from "./CardView";
import { ColumnPolicy } from "./ColumnPolicy";
import ColumnSettings from "./ColumnSettings";
import { resolveColumnAppearance } from "./columnStyleResolver";
import DoneColumnStack from "./DoneColumnStack";

interface Props {
	collapsed?: boolean;
	onToggleColumn?: (id: number) => void;
	column: Column;
	onOpenCard: (card: Card) => void;
	onSaveCard?: CardSaveHandler;
	onAddCard: (payload: BoardCreatePayload) => Promise<void>;
	onOpenRequested?: () => void;
	/** Shows only matching cards; WIP and the Done stack count stay honest (#283). */
	cardFilter?: (card: Card) => boolean;
	onUpdateColumn: (id: number, patch: ColumnPatch) => Promise<void>;
	onDeleteColumn: (id: number) => Promise<void>;
}

const WIP_BADGE = {
	under: { label: "Within WIP limit", className: "bg-white text-neutral-700" },
	at: {
		label: "WIP limit reached",
		className: "bg-warning-100 text-warning-900",
	},
	over: {
		label: "WIP limit exceeded",
		className: "bg-error-100 text-error-900",
	},
};

function WipBadge({
	column,
	status,
}: {
	column: Column;
	status: ReturnType<typeof wipStatus>;
}) {
	if (status === "unlimited") {
		return (
			<span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[12px] font-medium tabular-nums text-neutral-700">
				{column.cards.length}
			</span>
		);
	}
	const { label, className } = WIP_BADGE[status];
	return (
		<span
			title={label}
			className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium tabular-nums ${className}`}
		>
			<span className="sr-only">{label}: </span>
			{column.cards.length} / {column.wipLimit}
		</span>
	);
}

export default memo(ColumnView);

function ColumnView({
	collapsed = false,
	onToggleColumn,
	column,
	onOpenCard,
	onSaveCard,
	onAddCard,
	onOpenRequested,
	cardFilter,
	onUpdateColumn,
	onDeleteColumn,
}: Props) {
	const { id, isDone, color } = column;
	const headingId = useId();
	const scrollId = useId();
	const [editing, setEditing] = useState(false);
	const [doneExpanded, setDoneExpanded] = useState(false);
	const shownCards = useMemo(
		() => (cardFilter ? column.cards.filter(cardFilter) : column.cards),
		[column.cards, cardFilter],
	);
	const stackable = isDone && shownCards.length >= 2;
	const visibleCards =
		stackable && !doneExpanded ? shownCards.slice(0, 1) : shownCards;
	const [addCardTriggerSlot, setAddCardTriggerSlot] =
		useState<HTMLDivElement | null>(null);
	const columnRef = useRef<HTMLDivElement>(null);
	const columnContentRef = useRef<HTMLDivElement>(null);
	const columnMenuRef = useRef<HTMLButtonElement>(null);
	const { setNodeRef, isOver } = useDroppable({
		disabled: collapsed,
		id: `col-${column.id}`,
		data: { type: "column", columnId: column.id },
	});
	const status = wipStatus(column.cards.length, column.wipLimit);
	const over = status === "over";

	const appearance = useMemo(
		() => resolveColumnAppearance({ id, isDone, color }, over),
		[id, isDone, color, over],
	);

	const colorClassName =
		appearance.kind === "inline" ? "" : appearance.className;
	const colorStyle =
		appearance.kind === "inline" ? appearance.style : undefined;
	const StatusIcon = isDone ? Check : Circle;
	const iconClassName =
		appearance.kind === "default" || appearance.kind === "legacy"
			? appearance.iconClassName
			: "text-neutral-700";

	return (
		<section
			aria-labelledby={headingId}
			className={`flex min-h-0 flex-col ${collapsed ? "w-11" : "w-72"} overflow-clip rounded-lg border transition-colors ${colorClassName}`}
			style={colorStyle}
		>
			<header
				className={
					collapsed
						? "flex flex-col items-center py-2"
						: "flex shrink-0 items-center gap-1 px-2 py-2"
				}
			>
				{onToggleColumn && (
					<button
						type="button"
						title={column.title}
						aria-expanded={!collapsed}
						aria-label={`${collapsed ? "Expand" : "Collapse"} ${column.title} column`}
						onClick={() => onToggleColumn(id)}
						className={`flex shrink-0 items-center justify-center gap-2 rounded-sm text-neutral-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-primary-600 ${collapsed ? "flex-col px-1 py-1" : "order-last size-7"}`}
					>
						{collapsed ? (
							<>
								<PanelLeftOpen size={15} aria-hidden />
								<span className="text-sm font-semibold [writing-mode:vertical-rl]">
									{column.title}
								</span>
								<WipBadge column={column} status={status} />
							</>
						) : (
							<PanelLeftClose size={15} aria-hidden />
						)}
					</button>
				)}
				<div
					className={
						collapsed
							? "hidden"
							: "flex min-w-0 flex-1 items-center justify-between gap-1"
					}
				>
					<div className="flex min-w-0 items-center gap-1.5">
						<span
							role="img"
							aria-label={isDone ? "Done" : "Open"}
							className={`flex size-6 shrink-0 items-center justify-center rounded-full bg-white ${iconClassName}`}
						>
							<StatusIcon size={15} aria-hidden />
						</span>
						<h2
							id={headingId}
							className="truncate text-[15px] font-semibold text-ink"
						>
							{column.title}
						</h2>
						<WipBadge column={column} status={status} />
					</div>
					<div className="flex shrink-0 items-center gap-1">
						<div ref={setAddCardTriggerSlot} className="size-7" />
						<button
							ref={columnMenuRef}
							type="button"
							onClick={() => {
								if (!editing && columnRef.current)
									columnRef.current.scrollTop = 0;
								setEditing(!editing);
							}}
							aria-label={`Edit ${column.title} column`}
							aria-expanded={editing}
							className={`flex size-7 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
								editing
									? "bg-neutral-200 text-neutral-700"
									: "text-neutral-600 hover:bg-neutral-200 hover:text-neutral-700"
							}`}
						>
							<Settings2 size={15} aria-hidden />
						</button>
					</div>
				</div>
			</header>
			<div
				className={`flex min-h-0 ${collapsed ? "hidden" : ""} ${over ? "" : "bg-surface"}`}
			>
				<div
					id={scrollId}
					ref={columnRef}
					className="board-scroll min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto overscroll-y-contain ps-2 pe-1 pb-2"
				>
					<div ref={columnContentRef} className="flow-root">
						{column.policy && !editing && (
							<ColumnPolicy key={column.policy} policy={column.policy} />
						)}
						{editing && (
							<div className="px-1">
								<ColumnSettings
									column={column}
									onUpdateColumn={onUpdateColumn}
									onDeleteColumn={onDeleteColumn}
									onClose={() => setEditing(false)}
								/>
							</div>
						)}

						<SortableContext
							items={visibleCards.map((c) => `card-${c.id}`)}
							strategy={verticalListSortingStrategy}
						>
							<div
								ref={setNodeRef}
								className={`mt-2 flex min-h-16 flex-col gap-1.5 rounded-lg transition-colors ${
									isOver ? "bg-primary-100/40" : ""
								}`}
							>
								{shownCards.length === 0 && (
									<p className="rounded-lg border border-dashed border-neutral-300 bg-white/60 px-3 py-6 text-center text-[12px] text-neutral-700">
										{column.cards.length === 0
											? "Nothing here yet."
											: "No matching cards"}
									</p>
								)}
								{!collapsed &&
									visibleCards.map((card) => (
										<CardView
											key={card.id}
											card={card}
											onOpen={onOpenCard}
											onSaveCard={onSaveCard}
										/>
									))}
								{stackable && (
									<DoneColumnStack
										title={column.title}
										hiddenCount={shownCards.length - 1}
										expanded={doneExpanded}
										onToggle={() => setDoneExpanded((open) => !open)}
									/>
								)}
							</div>
						</SortableContext>

						<AddCard
							column={column}
							onAddCard={onAddCard}
							onOpenRequested={onOpenRequested}
							headerActions={{
								triggerSlot: addCardTriggerSlot,
								menuRef: columnMenuRef,
							}}
						/>
					</div>
				</div>
				{!collapsed && (
					<CamelScrollTrack
						axis="vertical"
						label={`Scroll ${column.title} cards`}
						viewportId={scrollId}
						viewportRef={columnRef}
						contentRef={columnContentRef}
					/>
				)}
			</div>
		</section>
	);
}
