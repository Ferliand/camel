import type { Ref } from "react";
import type { CardDensity } from "../../components/CardView";
import type { Column, User } from "../../types";
import { BoardNewTask } from "./BoardNewTask";
import { BoardOverview, type OverviewSelection } from "./BoardOverview";
import { boardStage, type summarizeBoard } from "./boardOverviewStats";
import type { BoardView } from "./BoardTaskList";

export const toolbarControl =
	"rounded-md border border-neutral-500 bg-white px-2 py-1.5 text-sm font-medium text-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 aria-pressed:underline";

export type DateFilter = "all" | "today" | "overdue";
export type AssigneeFilter = number | "unassigned" | null;
const selectionLabels: Record<OverviewSelection, string> = {
	done: "Done",
	inProgress: "In Progress",
	inReview: "In Review",
	overdue: "Overdue",
};

type BoardToolbarProps = {
	boardRef: Ref<HTMLDivElement>;
	summary: ReturnType<typeof summarizeBoard>;
	filtered: boolean;
	selection: OverviewSelection | null;
	setSelection: (selection: OverviewSelection | null) => void;
	view: BoardView;
	setView: (view: BoardView) => void;
	user: User;
	assigneeFilter: AssigneeFilter;
	setAssigneeFilter: (assignee: AssigneeFilter) => void;
	dateFilter: DateFilter;
	setDateFilter: (date: DateFilter) => void;
	columns: Column[];
	visibleColumns: Column[];
	assignees: Map<number, string>;
	sortByDeadline: boolean;
	setSortByDeadline: (sorted: boolean) => void;
	density: CardDensity;
	densityKey: string;
	setDensity: (density: CardDensity) => void;
	resetFilters: () => void;
	wipOver: number;
	currentMobileColumn: Column | undefined;
	setMobileColumn: (id: number) => void;
	announcement: string;
	onAddCard: (columnId: number, title: string) => Promise<boolean>;
};

export function BoardToolbar({
	boardRef,
	summary,
	filtered,
	selection,
	setSelection,
	view,
	setView,
	user,
	assigneeFilter,
	setAssigneeFilter,
	dateFilter,
	setDateFilter,
	columns,
	visibleColumns,
	assignees,
	sortByDeadline,
	setSortByDeadline,
	density,
	densityKey,
	setDensity,
	resetFilters,
	wipOver,
	currentMobileColumn,
	setMobileColumn,
	announcement,
	onAddCard,
}: BoardToolbarProps) {
	return (
		<div
			ref={boardRef}
			tabIndex={-1}
			className="shrink-0 space-y-2 border-b border-neutral-200 bg-white px-4 py-2"
		>
			<BoardOverview
				summary={summary}
				filtered={filtered}
				active={selection}
				onSelect={(next) => {
					setSelection(selection === next ? null : next);
				}}
			/>
			<div className="flex flex-wrap items-center gap-2">
				<div role="group" aria-label="Task view" className="flex gap-1">
					{(["Board", "List", "Timeline"] as const).map((mode) => (
						<button
							key={mode}
							type="button"
							className={toolbarControl}
							aria-pressed={view === mode}
							onClick={() => setView(mode)}
						>
							{mode}
						</button>
					))}
				</div>
				{user && (
					<button
						type="button"
						className={toolbarControl}
						aria-pressed={assigneeFilter === user.id}
						onClick={() =>
							setAssigneeFilter(assigneeFilter === user.id ? null : user.id)
						}
					>
						My Tasks
					</button>
				)}
				<button
					type="button"
					className={toolbarControl}
					aria-pressed={selection === "overdue" || dateFilter === "overdue"}
					onClick={() => {
						setSelection(null);
						setDateFilter(
							selection === "overdue" || dateFilter === "overdue"
								? "all"
								: "overdue",
						);
					}}
				>
					Overdue
				</button>
				{columns.some((column) => boardStage(column) === "inReview") && (
					<button
						type="button"
						className={toolbarControl}
						aria-pressed={selection === "inReview"}
						onClick={() =>
							setSelection(selection === "inReview" ? null : "inReview")
						}
					>
						In Review
					</button>
				)}
				<select
					aria-label="Filter by assignee"
					className={toolbarControl}
					value={assigneeFilter ?? ""}
					onChange={(e) =>
						setAssigneeFilter(
							e.target.value === "unassigned"
								? "unassigned"
								: e.target.value
									? Number(e.target.value)
									: null,
						)
					}
				>
					<option value="">Any assignee</option>
					<option value="unassigned">Unassigned</option>
					{user && !assignees.has(user.id) && (
						<option value={user.id}>{user.displayName}</option>
					)}
					{[...assignees].map(([id, name]) => (
						<option key={id} value={id}>
							{name}
						</option>
					))}
				</select>
				<select
					aria-label="Filter by deadline"
					className={toolbarControl}
					value={dateFilter}
					onChange={(e) => {
						if (selection === "overdue") setSelection(null);
						setDateFilter(e.target.value as DateFilter);
					}}
				>
					<option value="all">Any deadline</option>
					<option value="today">Today</option>
					<option value="overdue">Overdue</option>
				</select>
				<select
					aria-label="Sort tasks"
					className={toolbarControl}
					value={sortByDeadline ? "deadline" : "manual"}
					onChange={(e) => setSortByDeadline(e.target.value === "deadline")}
				>
					<option value="manual">Manual order</option>
					<option value="deadline">Deadline</option>
				</select>
				<select
					aria-label="Card density"
					className={toolbarControl}
					value={density}
					onChange={(e) => {
						const next = e.target.value as CardDensity;
						setDensity(next);
						try {
							window.localStorage.setItem(densityKey, next);
						} catch {
							// Keep the current session's preference.
						}
					}}
				>
					<option value="compact">Compact</option>
					<option value="comfortable">Comfortable</option>
					<option value="detailed">Detailed</option>
				</select>
				<span className="text-sm text-neutral-700">
					{wipOver
						? `WIP over in ${wipOver} ${wipOver === 1 ? "column" : "columns"}`
						: "WIP within limits"}
				</span>
				<BoardNewTask
					columns={columns}
					onAdd={onAddCard}
					controlClass={toolbarControl}
				/>
			</div>
			{filtered && (
				<div
					role="group"
					aria-label="Active filters"
					className="flex flex-wrap items-center gap-2"
				>
					{selection && (
						<button
							type="button"
							className={toolbarControl}
							aria-label={`Remove filter ${selectionLabels[selection]}`}
							onClick={() => setSelection(null)}
						>
							{selectionLabels[selection]} ×
						</button>
					)}
					{dateFilter !== "all" && (
						<button
							type="button"
							className={toolbarControl}
							aria-label={`Remove filter ${dateFilter === "today" ? "Today" : "Overdue"}`}
							onClick={() => setDateFilter("all")}
						>
							{dateFilter === "today" ? "Today" : "Overdue"} ×
						</button>
					)}
					{assigneeFilter !== null && (
						<button
							type="button"
							className={toolbarControl}
							aria-label="Remove assignee filter"
							onClick={() => setAssigneeFilter(null)}
						>
							{assigneeFilter === "unassigned"
								? "Unassigned"
								: assigneeFilter === user?.id
									? "My Tasks"
									: (assignees.get(assigneeFilter) ?? "Assignee")}{" "}
							×
						</button>
					)}
					<button
						type="button"
						className={toolbarControl}
						onClick={resetFilters}
					>
						Reset filters
					</button>
				</div>
			)}
			{view === "Board" && currentMobileColumn && (
				<label className="flex items-center gap-2 text-sm sm:hidden">
					Status
					<select
						className={toolbarControl}
						value={currentMobileColumn.id}
						onChange={(e) => setMobileColumn(Number(e.target.value))}
					>
						{visibleColumns.map((column) => (
							<option key={column.id} value={column.id}>
								{column.title} ({column.cards.length})
							</option>
						))}
					</select>
				</label>
			)}
			<p
				role="status"
				className={filtered && summary.total === 0 ? "text-sm" : "sr-only"}
			>
				{filtered && summary.total === 0
					? "No tasks match these filters."
					: announcement}
			</p>
			{view === "Board" && sortByDeadline && (
				<p className="text-sm">Drag to reorder is available in manual order.</p>
			)}
		</div>
	);
}
