import {
	closestCorners,
	DndContext,
	type DragEndEvent,
	type DragOverEvent,
	DragOverlay,
	type DragStartEvent,
	PointerSensor,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { Columns3, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { ApiError, api } from "../api";
import { CardBody, type CardDensity } from "../components/CardView";
import ColumnView from "../components/ColumnView";
import EmptyState from "../components/EmptyState";
import TemplatePicker from "../components/TemplatePicker";
import TrashZone from "../components/TrashZone";
import { useBoard } from "../context/BoardContext";
import type { OverviewSelection } from "../features/board/BoardOverview";
import {
	type AssigneeFilter,
	BoardToolbar,
	type DateFilter,
	toolbarControl,
} from "../features/board/BoardToolbar";
import {
	boardStage,
	deadlineDaysPast,
	restoreDraggedCard,
	summarizeBoard,
	workspaceCalendarDate,
} from "../features/board/boardOverviewStats";
import { BoardTaskList, type BoardView } from "../features/board/BoardTaskList";
import { WORKSPACE_TEMPLATES } from "../lib/templates";
import type { WorkspaceTemplate } from "../lib/templates";
import type { Card, Column } from "../types";

function cardIdFrom(dndId: string | number): number | null {
	const s = String(dndId);
	return s.startsWith("card-") ? Number(s.slice(5)) : null;
}

function columnIdFrom(dndId: string | number): number | null {
	const s = String(dndId);
	return s.startsWith("col-") ? Number(s.slice(4)) : null;
}

function findColumnOfCard(
	columns: Column[],
	cardId: number,
): Column | undefined {
	return columns.find((col) => col.cards.some((c) => c.id === cardId));
}

function AddColumn({
	onAddColumn,
	compact = false,
}: {
	onAddColumn: (title: string) => Promise<void>;
	compact?: boolean;
}) {
	const [open, setOpen] = useState(false);
	const [title, setTitle] = useState("");

	if (!open) {
		return (
			<button
				onClick={() => setOpen(true)}
				className={`flex ${compact ? "w-auto whitespace-nowrap" : "w-72"} shrink-0 items-center gap-1.5 self-start rounded-xl border border-dashed border-neutral-500 px-3 py-2.5 text-left text-sm font-medium text-neutral-700 transition-colors hover:border-primary-300 hover:bg-primary-100/50 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600`}
			>
				<Plus size={16} className="shrink-0" aria-hidden />
				Add column
			</button>
		);
	}

	const submit = async () => {
		if (title.trim() === "") return;
		await onAddColumn(title.trim());
		setTitle("");
		setOpen(false);
	};

	return (
		<div className="w-72 shrink-0 self-start space-y-2 rounded-xl border border-neutral-200 bg-neutral-100 p-3 shadow-sm">
			<input
				autoFocus
				value={title}
				onChange={(e) => setTitle(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "Enter") {
						e.preventDefault();
						void submit();
					}
					if (e.key === "Escape") setOpen(false);
				}}
				placeholder="Column title"
				className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-primary-600 focus:shadow-[0_0_0_3px_oklch(55%_0.076_250_/_0.15)] focus:outline-none"
			/>
			<div className="flex gap-2">
				<button
					onClick={() => void submit()}
					className="rounded-md bg-primary-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
				>
					Add column
				</button>
				<button
					onClick={() => setOpen(false)}
					className="rounded-md px-3 py-1.5 text-sm font-medium text-primary-600 hover:bg-primary-100 hover:text-primary-700"
				>
					Cancel
				</button>
			</div>
		</div>
	);
}

export default function BoardPage() {
	const {
		columns,
		setColumns,
		loadError,
		refresh,
		cancelScheduledRefresh,
		showToast,
		deleteCard,
		activeWorkspaceId,
		activeWorkspace,
		user,
	} = useBoard();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const [activeCard, setActiveCard] = useState<Card | null>(null);
	const [pickerState, setPickerState] = useState<
		"idle" | "loading" | "success"
	>("idle");
	const [startBlank, setStartBlank] = useState(false);
	const snapshotRef = useRef<Column[] | null>(null);
	const draggedCardId = useRef<number | null>(null);
	const dragRequestInFlight = useRef(false);
	const timezone = activeWorkspace?.timezone;
	const [now, setNow] = useState(() => new Date());
	const today = workspaceCalendarDate(now, timezone);
	const [view, setView] = useState<BoardView>("Board");
	const [selection, setSelection] = useState<OverviewSelection | null>(null);
	const [dateFilter, setDateFilter] = useState<DateFilter>("all");
	const [assigneeFilter, setAssigneeFilter] = useState<AssigneeFilter>(null);
	const [sortByDeadline, setSortByDeadline] = useState(false);
	const [mobileColumn, setMobileColumn] = useState<number | null>(null);
	const [announcement, setAnnouncement] = useState("");
	const originRef = useRef<{ cardId: number; columnId: number } | null>(null);
	const boardRef = useRef<HTMLDivElement>(null);
	const densityKey = `camel.board.density.${user?.id ?? "guest"}`;
	const [density, setDensity] = useState<CardDensity>(() => {
		try {
			const stored = window.localStorage.getItem(densityKey);
			if (stored === "compact" || stored === "detailed") return stored;
		} catch {
			// The browser may disable storage.
		}
		return "comfortable";
	});

	useEffect(() => {
		const updateClock = () => setNow(new Date());
		const timer = window.setInterval(updateClock, 60_000);
		document.addEventListener("visibilitychange", updateClock);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", updateClock);
		};
	}, []);

	useEffect(() => {
		if (pathname !== "/board" || !originRef.current) return;
		const { cardId, columnId } = originRef.current;
		originRef.current = null;
		const card = document.querySelector<HTMLElement>(
			`[data-board-card="${cardId}"]`,
		);
		if (card?.offsetParent || card?.getClientRects().length) {
			card.focus({ preventScroll: true });
			return;
		}
		const heading = document.getElementById(`board-column-${columnId}`);
		(heading?.getClientRects().length ? heading : boardRef.current)?.focus();
		setAnnouncement("The task is no longer visible in this view.");
	}, [pathname]);

	const filtered =
		selection !== null || dateFilter !== "all" || assigneeFilter !== null;
	const visibleColumns = (columns ?? []).map((column) => {
		const stage = boardStage(column);
		const cards = column.cards.filter((card) => {
			if (selection && selection !== "overdue" && selection !== stage)
				return false;
			if (assigneeFilter === "unassigned" && card.assignees.length > 0)
				return false;
			if (
				typeof assigneeFilter === "number" &&
				!card.assignees.some((assignee) => assignee.id === assigneeFilter)
			)
				return false;
			const daysPast = deadlineDaysPast(card.dueDate, today);
			if (selection === "overdue" || dateFilter === "overdue") {
				if (stage === "done" || daysPast === null || daysPast <= 0)
					return false;
			}
			return dateFilter !== "today" || (stage !== "done" && daysPast === 0);
		});
		if (sortByDeadline) {
			cards.sort((a, b) => {
				if (a.dueDate === b.dueDate) return 0;
				if (a.dueDate === null) return 1;
				if (b.dueDate === null) return -1;
				return a.dueDate.localeCompare(b.dueDate);
			});
		}
		return { ...column, cards };
	});
	const summary = summarizeBoard(visibleColumns, today);
	const assignees = new Map(
		(columns ?? []).flatMap((column) =>
			column.cards.flatMap((card) =>
				card.assignees.map(
					(assignee) => [assignee.id, assignee.displayName] as const,
				),
			),
		),
	);
	const currentMobileColumn =
		visibleColumns.find((column) => column.id === mobileColumn) ??
		(filtered
			? visibleColumns.find((column) => column.cards.length > 0)
			: undefined) ??
		visibleColumns[0];
	const wipOver =
		columns?.filter(
			(column) =>
				column.wipLimit !== null && column.cards.length > column.wipLimit,
		).length ?? 0;
	const resetFilters = () => {
		setSelection(null);
		setDateFilter("all");
		setAssigneeFilter(null);
		setMobileColumn(null);
	};

	// Card click opens the route-driven context panel (deep-linkable URL).
	const onOpenCard = useCallback(
		(card: Card) => {
			originRef.current = { cardId: card.id, columnId: card.columnId };
			setAnnouncement("");
			navigate(`/board/card/${card.id}`);
		},
		[navigate],
	);

	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
	);

	const onDragStart = (event: DragStartEvent) => {
		if (!columns || dragRequestInFlight.current) return;
		const cardId = cardIdFrom(event.active.id);
		if (cardId === null) return;
		snapshotRef.current = columns;
		draggedCardId.current = cardId;
		const col = findColumnOfCard(columns, cardId);
		setActiveCard(col?.cards.find((c) => c.id === cardId) ?? null);
	};

	const onDragOver = (event: DragOverEvent) => {
		const { active, over } = event;
		if (!over || !columns || dragRequestInFlight.current) return;
		const cardId = cardIdFrom(active.id);
		if (cardId === null) return;

		const sourceCol = findColumnOfCard(columns, cardId);
		const targetColId =
			columnIdFrom(over.id) ??
			findColumnOfCard(columns, cardIdFrom(over.id) ?? -1)?.id;
		if (!sourceCol || targetColId === undefined || sourceCol.id === targetColId)
			return;

		// Move the card across columns in local state so the preview follows.
		setColumns((cols) => {
			if (!cols) return cols;
			const liveSource = findColumnOfCard(cols, cardId);
			const card = liveSource?.cards.find((c) => c.id === cardId);
			if (!card) return cols;
			const overCardId = cardIdFrom(over.id);
			return cols.map((col) => {
				if (col.id === targetColId && liveSource?.id === targetColId)
					return col;
				if (col.id === liveSource?.id) {
					return { ...col, cards: col.cards.filter((c) => c.id !== cardId) };
				}
				if (col.id === targetColId) {
					const cards = col.cards.filter((c) => c.id !== cardId);
					const overIndex =
						overCardId === null
							? cards.length
							: cards.findIndex((c) => c.id === overCardId);
					const insertAt = overIndex === -1 ? cards.length : overIndex;
					const moved = { ...card, columnId: col.id };
					return {
						...col,
						cards: [
							...cards.slice(0, insertAt),
							moved,
							...cards.slice(insertAt),
						],
					};
				}
				return col;
			});
		});
	};

	const revert = useCallback(
		(allowMissing = false) => {
			const before = snapshotRef.current;
			const cardId = draggedCardId.current;
			if (before && cardId !== null) {
				setColumns((current) =>
					current
						? restoreDraggedCard(current, before, cardId, allowMissing)
						: current,
				);
			}
			snapshotRef.current = null;
			draggedCardId.current = null;
		},
		[setColumns],
	);

	const onDragEnd = async (event: DragEndEvent) => {
		setActiveCard(null);
		const { active, over } = event;
		if (!columns || dragRequestInFlight.current) return;
		const cardId = cardIdFrom(active.id);
		if (cardId === null || !over) {
			revert();
			return;
		}

		// Dropped on the trash target: soft delete the card. ContextPanel (if open
		// for this card) self-closes once refresh removes it from columns.
		if (over.id === "trash") {
			// Remove the card from local state immediately so it vanishes on drop
			// instead of lingering in the board until the request + refresh land.
			setColumns((cols) =>
				cols
					? cols.map((c) => ({
							...c,
							cards: c.cards.filter((card) => card.id !== cardId),
						}))
					: cols,
			);
			dragRequestInFlight.current = true;
			try {
				cancelScheduledRefresh();
				await deleteCard(cardId);
				snapshotRef.current = null;
			} catch {
				revert(true);
				showToast(
					"Couldn't delete the card. Check your connection and try again.",
					"error",
				);
			} finally {
				dragRequestInFlight.current = false;
			}
			return;
		}

		const col = findColumnOfCard(columns, cardId);
		if (!col) {
			revert();
			return;
		}

		// Same-column reorder: compute the final index from the over target.
		let index = col.cards.findIndex((c) => c.id === cardId);
		const overCardId = cardIdFrom(over.id);
		if (overCardId !== null && overCardId !== cardId) {
			const overCol = findColumnOfCard(columns, overCardId);
			if (overCol && overCol.id === col.id) {
				const from = index;
				const to = overCol.cards.findIndex((c) => c.id === overCardId);
				if (from !== to) {
					index = to;
					setColumns(
						columns.map((c) =>
							c.id === col.id
								? { ...c, cards: arrayMove(c.cards, from, to) }
								: c,
						),
					);
				}
			}
		}

		const before = snapshotRef.current;
		const movedAcross =
			before && findColumnOfCard(before, cardId)?.id !== col.id;
		const reordered =
			index !==
			before
				?.find((c) => c.id === col.id)
				?.cards.findIndex((c) => c.id === cardId);

		if (!movedAcross && !reordered) {
			snapshotRef.current = null;
			return;
		}

		// Version from the pre-drag snapshot: detects a concurrent move by a teammate.
		const version = before
			? findColumnOfCard(before, cardId)?.cards.find((c) => c.id === cardId)
					?.version
			: undefined;

		if (activeWorkspaceId === null) {
			revert();
			return;
		}

		dragRequestInFlight.current = true;
		try {
			cancelScheduledRefresh();
			await api.moveCard(activeWorkspaceId, cardId, {
				toColumnId: col.id,
				index,
				version,
			});
			snapshotRef.current = null;
			await refresh();
		} catch (err) {
			revert();
			if (err instanceof ApiError && err.code === "version_conflict") {
				showToast(
					"Someone else moved this card first — board refreshed.",
					"warning",
				);
				await refresh();
			} else if (err instanceof ApiError && err.status === 409) {
				showToast("WIP limit reached — finish something first.", "warning");
			} else {
				showToast(
					"Couldn't move the card. Check your connection and try again.",
					"error",
				);
			}
		} finally {
			dragRequestInFlight.current = false;
		}
	};

	const onAddCard = useCallback(
		async (columnId: number, title: string) => {
			if (activeWorkspaceId === null) return false;
			try {
				cancelScheduledRefresh();
				await api.createCard(activeWorkspaceId, { columnId, title });
				await refresh();
				return true;
			} catch (err) {
				if (err instanceof ApiError && err.status === 409) {
					showToast("WIP limit reached — finish something first.", "warning");
				} else {
					showToast(
						"Couldn't add the card. Check your connection and try again.",
						"error",
					);
				}
				return false;
			}
		},
		[activeWorkspaceId, cancelScheduledRefresh, refresh, showToast],
	);

	const onUpdateColumn = useCallback(
		async (
			id: number,
			patch: {
				title?: string;
				wipLimit?: number | null;
				policy?: string;
				isDone?: boolean;
				isSignable?: boolean;
				signableAssigneeId?: number | null;
				color?: string | null;
			},
		) => {
			if (activeWorkspaceId === null) return;
			try {
				cancelScheduledRefresh();
				await api.updateColumn(activeWorkspaceId, id, patch);
				await refresh();
			} catch {
				showToast("Couldn't update the column. Try again.", "error");
			}
		},
		[activeWorkspaceId, cancelScheduledRefresh, refresh, showToast],
	);

	const onAddColumn = useCallback(
		async (title: string) => {
			if (activeWorkspaceId === null) return;
			try {
				cancelScheduledRefresh();
				await api.createColumn(activeWorkspaceId, title);
				await refresh();
			} catch {
				showToast(
					"Couldn't add the column. Check your connection and try again.",
					"error",
				);
			}
		},
		[activeWorkspaceId, cancelScheduledRefresh, refresh, showToast],
	);

	const onStartBlank = useCallback(() => {
		setStartBlank(true);
	}, []);

	const onApplyTemplate = useCallback(
		async (template: WorkspaceTemplate) => {
			if (activeWorkspaceId === null) return;
			setPickerState("loading");
			try {
				cancelScheduledRefresh();
				await api.applyTemplate(activeWorkspaceId, {
					templateName: template.name,
					columns: template.columns,
				});
				setPickerState("success");
				window.setTimeout(() => {
					void refresh().then(() => setPickerState("idle"));
				}, 2000);
			} catch (err) {
				if (err instanceof ApiError && err.status === 409) {
					await refresh();
					setPickerState("idle");
				} else {
					showToast(
						"Couldn't apply the template. Check your connection and try again.",
						"error",
					);
					setPickerState("idle");
				}
			}
		},
		[activeWorkspaceId, cancelScheduledRefresh, refresh, showToast],
	);

	return (
		<div className="flex h-full flex-col">
			{/* Board identity heading — visually carried by the toolbar/columns, but
			    kept in the document so heading order starts at h1 (topbar is a span). */}
			<h1 className="sr-only">Board</h1>
			{!loadError && columns && columns.length > 0 && (
				<BoardToolbar
					boardRef={boardRef}
					summary={summary}
					filtered={filtered}
					selection={selection}
					setSelection={(value) => {
						setSelection(value);
						setMobileColumn(null);
					}}
					view={view}
					setView={setView}
					user={user}
					assigneeFilter={assigneeFilter}
					setAssigneeFilter={(value) => {
						setAssigneeFilter(value);
						setMobileColumn(null);
					}}
					dateFilter={dateFilter}
					setDateFilter={(value) => {
						setDateFilter(value);
						setMobileColumn(null);
					}}
					columns={columns}
					visibleColumns={visibleColumns}
					assignees={assignees}
					sortByDeadline={sortByDeadline}
					setSortByDeadline={setSortByDeadline}
					density={density}
					densityKey={densityKey}
					setDensity={setDensity}
					resetFilters={resetFilters}
					wipOver={wipOver}
					currentMobileColumn={currentMobileColumn}
					setMobileColumn={setMobileColumn}
					announcement={announcement}
					onAddCard={onAddCard}
				/>
			)}

			<div className="relative min-h-0 flex-1 overflow-auto bg-neutral-100 p-3">
				{loadError && (
					<div
						role="alert"
						className="mx-auto max-w-md space-y-2 rounded-md border border-error-500 bg-error-100 px-4 py-3 text-sm text-error-900"
					>
						<p>Couldn't load the board.</p>
						<button
							type="button"
							className={toolbarControl}
							onClick={() => void refresh()}
						>
							Try again
						</button>
					</div>
				)}
				{!loadError && columns === null && (
					<div
						aria-label="Loading board"
						role="status"
						className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
					>
						{[1, 2, 3, 4, 5].map((column) => (
							<div
								key={column}
								aria-hidden
								className="space-y-2 rounded-xl bg-neutral-200 p-3 motion-safe:animate-pulse"
							>
								<div className="mb-4 h-4 w-1/2 rounded-md bg-neutral-300" />
								{[1, 2, 3].map((card) => (
									<div key={card} className="h-16 rounded-lg bg-white" />
								))}
							</div>
						))}
					</div>
				)}
				{!loadError && columns && view !== "Board" && (
					<BoardTaskList
						columns={visibleColumns}
						onOpen={onOpenCard}
						timeline={view === "Timeline"}
						today={today}
						now={now}
						density={density}
					/>
				)}
				{!loadError && columns && view === "Board" && (
					<DndContext
						sensors={sensors}
						collisionDetection={closestCorners}
						onDragStart={onDragStart}
						onDragOver={onDragOver}
						onDragEnd={onDragEnd}
						onDragCancel={() => {
							setActiveCard(null);
							if (!dragRequestInFlight.current) revert();
						}}
					>
						{columns.length === 0 ? (
							<div className="flex h-full items-center justify-center">
								{startBlank ? (
									<EmptyState
										icon={Columns3}
										title="Start your board"
										description="Columns are the stages your work moves through — like To do, In progress, and Done. Add your first one to get going."
										action={<AddColumn onAddColumn={onAddColumn} />}
									/>
								) : (
									<TemplatePicker
										templates={WORKSPACE_TEMPLATES}
										state={pickerState}
										onApply={onApplyTemplate}
										onStartBlank={onStartBlank}
									/>
								)}
							</div>
						) : (
							<div className="flex min-h-full flex-col gap-3 pb-2 sm:flex-row sm:items-start">
								{columns.map((column, i) => (
									<div
										key={column.id}
										className={`w-full sm:min-w-68 sm:flex-1 sm:basis-0 ${currentMobileColumn?.id === column.id ? "" : "hidden sm:block"}`}
									>
										<ColumnView
											column={column}
											shownCards={visibleColumns[i].cards}
											filtered={filtered}
											today={today}
											now={now}
											density={density}
											sortable={!sortByDeadline}
											onOpenCard={onOpenCard}
											onAddCard={onAddCard}
											onUpdateColumn={onUpdateColumn}
										/>
									</div>
								))}
								<AddColumn onAddColumn={onAddColumn} compact />
							</div>
						)}
						<DragOverlay>
							{activeCard && (
								<div className="rotate-2 cursor-grabbing rounded-md border border-primary-300 bg-white py-2.5 pr-3 pl-3.5 shadow-lg ring-1 ring-primary-600/10">
									<CardBody card={activeCard} />
								</div>
							)}
						</DragOverlay>
						<TrashZone visible={activeCard !== null} />
					</DndContext>
				)}
			</div>

			{/* Context panel route (/board/card/:id) renders here. */}
			<Outlet />
		</div>
	);
}
