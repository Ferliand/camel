import {
	type CollisionDetection,
	DndContext,
	DragOverlay,
} from "@dnd-kit/core";
import { Columns3 } from "lucide-react";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { Outlet, useMatch, useNavigate } from "react-router";
import EmptyState from "../../shared/EmptyState";
import { TaskMetadataCatalogProvider } from "../../shared/TaskMetadataCatalogProvider";
import { useShowToast } from "../../shared/ToastContext";
import { useWorkspace } from "../../shared/WorkspaceContext";
import type { Card } from "../../types";
import { AddColumn } from "./AddColumn";
import { BoardActiveFilters } from "./BoardActiveFilters";
import type { useBoard } from "./BoardContext";
import { BoardDisplayControls } from "./BoardDisplayControls";
import BoardTimelinePanel from "./BoardTimelinePanel";
import { BoardToolbar } from "./BoardToolbar";
import {
	cardMatchesBoardFilters,
	dueThisWeekWindow,
	filterColumnCards,
	hasActiveBoardFilters,
} from "./boardCardFilters";
import { boardCollisionDetection } from "./boardCollisionDetection";
import { cardIdFrom, findColumnOfCard } from "./boardPageUtils";
import { CamelScrollTrack } from "./CamelScrollTrack";
import { CardBody, type CardSaveHandler } from "./CardView";
import ColumnView from "./ColumnView";
import ListView from "./ListView";
import TemplatePicker from "./TemplatePicker";
import TrashZone from "./TrashZone";
import { WORKSPACE_TEMPLATES } from "./templates";
import { useBoardDragInteractions } from "./useBoardDragInteractions";
import { useBoardPageActions } from "./useBoardPageActions";
import { usePersonalBoard } from "./usePersonalBoard";
import { useWorkspaceToday } from "./useWorkspaceToday";

export function BoardPageSurface({
	board,
}: {
	board: ReturnType<typeof useBoard>;
}) {
	const { columns, loadError, saveCard } = board;
	const scrollId = useId();
	const boardScrollRef = useRef<HTMLDivElement>(null);
	const boardContentRef = useRef<HTMLDivElement>(null);
	// saveCard's identity follows `columns`; a stable wrapper keeps memoized
	// columns and cards from re-rendering on every board refresh.
	const saveCardRef = useRef(saveCard);
	saveCardRef.current = saveCard;
	const onSaveCard = useCallback<CardSaveHandler>(
		(id, patch) => saveCardRef.current(id, patch),
		[],
	);
	const {
		activeWorkspaceId,
		user,
		activeWorkspace,
		boardViewMode,
		setBoardViewMode,
	} = useWorkspace();
	const personal = usePersonalBoard(user?.id, activeWorkspaceId);
	const { filters, setFilters, prefs, toggleColumn } = personal;
	const timezone = activeWorkspace?.timezone;
	const today = useWorkspaceToday(timezone, filters.dueThisWeek);
	const cardFilter = useMemo(() => {
		if (!hasActiveBoardFilters(filters)) return undefined;
		const week =
			today === null ? null : dueThisWeekWindow(new Date(), timezone);
		return (card: Card) => cardMatchesBoardFilters(card, filters, week);
	}, [filters, timezone, today]);
	// An empty Board is not a "no match": it needs at least one card.
	const noMatches = useMemo(() => {
		if (!cardFilter || !columns) return false;
		const cards = columns.flatMap((column) => column.cards);
		return cards.length > 0 && !cards.some(cardFilter);
	}, [columns, cardFilter]);
	const filterTriggerRef = useRef<HTMLButtonElement>(null);
	// Filters apply to every view; Kanban filters in ColumnView to keep DnD whole.
	const viewColumns = useMemo(
		() => (columns ? filterColumnCards(columns, cardFilter) : columns),
		[columns, cardFilter],
	);
	const hasColumns = !loadError && Boolean(columns?.length);
	const hasBoardColumns = boardViewMode === "board" && hasColumns;
	const showToast = useShowToast();
	const navigate = useNavigate();
	const cardDetailOpen = useMatch("/board/card/:cardId") !== null;
	const [createTarget, setCreateTarget] = useState<{
		workspaceId: number;
		columnId: number;
	} | null>(null);
	const consumeCreateTarget = useCallback(() => setCreateTarget(null), []);
	const onNewTask = (columnId: number) => {
		if (activeWorkspaceId === null) return;
		if (prefs.collapsed.includes(columnId)) toggleColumn(columnId);
		setCreateTarget({ workspaceId: activeWorkspaceId, columnId });
		if (boardViewMode !== "board") setBoardViewMode("board");
	};
	const onOpenCard = useCallback(
		(card: Card) => navigate(`/board/card/${card.id}`),
		[navigate],
	);
	const {
		activeCard,
		changeColumn,
		onDragEnd,
		onDragOver,
		onDragStart,
		revert,
		sensors,
		setActiveCard,
	} = useBoardDragInteractions({ activeWorkspaceId, board, showToast });
	// The card's column comes from board state: its own droppable can be
	// missing, e.g. while it sits hidden in a collapsed Done stack (#287).
	const collisionDetection = useCallback<CollisionDetection>(
		(args) =>
			boardCollisionDetection(
				args,
				columns
					? findColumnOfCard(columns, cardIdFrom(args.active.id) ?? -1)?.id
					: undefined,
			),
		[columns],
	);
	const {
		onAddCard,
		onAddColumn,
		onApplyTemplate,
		onDeleteColumn,
		onStartBlank,
		onUpdateColumn,
		pickerState,
		startBlank,
	} = useBoardPageActions({ activeWorkspaceId, board, showToast });
	return (
		<div data-card-density={prefs.density} className="flex h-full flex-col">
			<TaskMetadataCatalogProvider workspaceId={activeWorkspaceId}>
				{columns !== null && (
					<BoardToolbar
						columns={columns}
						boardViewMode={boardViewMode}
						setBoardViewMode={setBoardViewMode}
						onNewTask={
							activeWorkspaceId !== null && !cardDetailOpen && !loadError
								? onNewTask
								: undefined
						}
						filters={
							hasColumns && (
								<BoardDisplayControls
									key={`${user?.id}:${activeWorkspaceId}`}
									board={personal}
									showDensity={boardViewMode === "board"}
									trigger={filterTriggerRef}
								/>
							)
						}
					/>
				)}
				{hasColumns && (
					<BoardActiveFilters
						filters={filters}
						onChange={setFilters}
						noMatches={noMatches}
						focusAfterClearRef={filterTriggerRef}
					/>
				)}

				<div
					id={scrollId}
					ref={boardScrollRef}
					className={`relative flex-1 overflow-x-auto p-3 md:p-4 ${hasBoardColumns ? "min-h-0 overflow-y-hidden board-scroll" : ""}`}
				>
					{loadError && (
						<div className="mx-auto max-w-md rounded-md border border-error-500 bg-error-100 px-4 py-3 text-sm text-error-900">
							Couldn’t load the board. Check that the server is running, then
							refresh.
						</div>
					)}
					{!loadError && columns === null && (
						<p className="text-sm text-neutral-500">Loading board…</p>
					)}
					{!loadError && columns && boardViewMode === "board" && (
						<DndContext
							sensors={sensors}
							collisionDetection={collisionDetection}
							onDragStart={onDragStart}
							onDragOver={onDragOver}
							onDragEnd={onDragEnd}
							onDragCancel={() => {
								setActiveCard(null);
								revert();
							}}
						>
							{columns.length === 0 ? (
								<div className="flex h-full items-center justify-center">
									{startBlank ? (
										<EmptyState
											icon={Columns3}
											title="Start your board"
											description="Use columns for stages like To do, In progress, and Done. Add a column to get started."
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
								<div
									ref={boardContentRef}
									className="flex h-full w-max min-w-full items-start gap-3 pb-2"
								>
									{columns.map((column, i) => (
										<div
											key={column.id}
											className="flex max-h-full motion-safe:animate-rise-in shrink-0 flex-col"
											style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
										>
											<ColumnView
												collapsed={prefs.collapsed.includes(column.id)}
												onToggleColumn={toggleColumn}
												column={column}
												onOpenCard={onOpenCard}
												onSaveCard={onSaveCard}
												onAddCard={onAddCard}
												cardFilter={cardFilter}
												onOpenRequested={
													createTarget?.workspaceId === activeWorkspaceId &&
													createTarget?.columnId === column.id
														? consumeCreateTarget
														: undefined
												}
												onUpdateColumn={onUpdateColumn}
												onDeleteColumn={onDeleteColumn}
											/>
										</div>
									))}
									<AddColumn onAddColumn={onAddColumn} />
								</div>
							)}
							<DragOverlay>
								{activeCard && (
									<div className="board-task relative rotate-2 cursor-grabbing rounded-lg border border-neutral-200 bg-white px-2.5 py-2 shadow-md ring-1 ring-primary-600/10">
										<CardBody card={activeCard} />
									</div>
								)}
							</DragOverlay>
							<TrashZone visible={activeCard !== null} />
						</DndContext>
					)}
					{!loadError && viewColumns && boardViewMode === "list" && (
						<ListView
							columns={viewColumns}
							filtered={cardFilter !== undefined}
							onOpenCard={onOpenCard}
							onColumnChange={(card, toColumnId) =>
								void changeColumn(card, toColumnId)
							}
						/>
					)}
					{!loadError && viewColumns && boardViewMode === "timeline" && (
						<BoardTimelinePanel
							columns={viewColumns}
							onOpenCard={onOpenCard}
							saveCard={onSaveCard}
						/>
					)}
				</div>
				{hasBoardColumns && (
					<CamelScrollTrack
						axis="horizontal"
						label="Scroll across Kanban columns"
						viewportId={scrollId}
						viewportRef={boardScrollRef}
						contentRef={boardContentRef}
					/>
				)}
			</TaskMetadataCatalogProvider>

			{/* Context panel route (/board/card/:id) renders here. */}
			<Outlet />
		</div>
	);
}
