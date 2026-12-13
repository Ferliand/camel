import { CalendarClock } from "lucide-react";
import { inputBaseClass, inputOkClass } from "../../shared/atomClasses";
import { useTaskMetadataCatalogs } from "../../shared/TaskMetadataCatalogProvider";
import type { BoardCardFilters } from "./boardCardFilters";

const PILL_INPUT_CLASS = inputBaseClass.replace("rounded-md", "rounded-full");
const SELECT_CLASS = `h-9 max-w-[11rem] px-3 text-sm transition-colors motion-reduce:transition-none ${PILL_INPUT_CLASS} ${inputOkClass}`;

type IdKey = "labelId" | "assigneeId" | "projectId";

interface Option {
	id: number;
	name: string;
}

function FilterSelect({
	label,
	anyLabel,
	options,
	value,
	onChange,
}: {
	label: string;
	anyLabel: string;
	options: Option[];
	value: number | null;
	onChange: (value: number | null) => void;
}) {
	// Keep a selection visible even after its option leaves the catalog.
	const shown =
		value !== null && !options.some((option) => option.id === value)
			? [...options, { id: value, name: "Unavailable" }]
			: options;
	return (
		<select
			aria-label={label}
			value={value === null ? "" : String(value)}
			onChange={(event) =>
				onChange(event.target.value ? Number(event.target.value) : null)
			}
			className={SELECT_CLASS}
		>
			<option value="">{anyLabel}</option>
			{shown.map((option) => (
				<option key={option.id} value={option.id}>
					{option.name}
				</option>
			))}
		</select>
	);
}

/** The Board toolbar's card filters (#283). */
export function BoardFilterControls({
	filters,
	onChange,
}: {
	filters: BoardCardFilters;
	onChange: (filters: BoardCardFilters) => void;
}) {
	const catalogs = useTaskMetadataCatalogs();
	const ready = <T,>(entry: { status: string; items?: T[] }) =>
		entry.status === "ready" ? (entry.items ?? []) : [];
	const set = (key: IdKey) => (value: number | null) =>
		onChange({ ...filters, [key]: value });

	return (
		<div
			role="group"
			aria-label="Filter cards"
			className="flex flex-wrap items-center gap-2"
		>
			<FilterSelect
				label="Filter by label"
				anyLabel="Any label"
				options={ready(catalogs.label)}
				value={filters.labelId}
				onChange={set("labelId")}
			/>
			<FilterSelect
				label="Filter by assignee"
				anyLabel="Any assignee"
				options={ready(catalogs.assignee).map((member) => ({
					id: member.userId,
					name: member.displayName,
				}))}
				value={filters.assigneeId}
				onChange={set("assigneeId")}
			/>
			<FilterSelect
				label="Filter by project"
				anyLabel="Any project"
				options={ready(catalogs.project)}
				value={filters.projectId}
				onChange={set("projectId")}
			/>
			<button
				type="button"
				aria-pressed={filters.dueThisWeek}
				onClick={() =>
					onChange({ ...filters, dueThisWeek: !filters.dueThisWeek })
				}
				className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 motion-reduce:transition-none ${
					filters.dueThisWeek
						? "border-ink bg-ink text-white"
						: "border-neutral-500 bg-white text-ink hover:border-neutral-600"
				}`}
			>
				<CalendarClock size={15} aria-hidden />
				Due this week
			</button>
		</div>
	);
}
