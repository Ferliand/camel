import {
	CalendarClock,
	ChevronDown,
	Folder,
	type LucideIcon,
	Tag,
	UserRound,
} from "lucide-react";
import type { Ref } from "react";
import type { BoardCardFilters } from "./boardCardFilters";
import {
	type BoardFilterOption,
	useBoardFilterOptions,
} from "./useBoardFilterOptions";

const control =
	"h-9 pointer-coarse:h-11 min-w-0 cursor-pointer rounded-md border text-sm font-medium hover:border-neutral-500 active:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-50";
const idle = "border-neutral-300 bg-white text-neutral-700";
const selected = "border-primary-400 bg-primary-100 text-primary-800";

type IdKey = "labelId" | "assigneeId" | "projectId";

function FilterSelect({
	icon: Icon,
	label,
	anyLabel,
	options,
	value,
	onChange,
	selectRef,
}: {
	icon: LucideIcon;
	label: string;
	anyLabel: string;
	options: BoardFilterOption[];
	value: number | null;
	onChange: (value: number | null) => void;
	selectRef?: Ref<HTMLSelectElement>;
}) {
	// Keep a selection visible even after its option leaves the catalog.
	const shown =
		value !== null && !options.some((option) => option.id === value)
			? [...options, { id: value, name: "Unavailable" }]
			: options;
	return (
		<div
			className={`relative flex min-w-0 items-center ${value === null ? "text-neutral-600" : "text-primary-700"}`}
		>
			<Icon
				size={14}
				aria-hidden
				className="pointer-events-none absolute left-2.5"
			/>
			<select
				ref={selectRef}
				aria-label={label}
				value={value === null ? "" : String(value)}
				onChange={(event) =>
					onChange(event.target.value ? Number(event.target.value) : null)
				}
				className={`${control} w-full appearance-none truncate pl-8 pr-6 ${value === null ? idle : selected}`}
			>
				<option value="">{anyLabel}</option>
				{shown.map((option) => (
					<option key={option.id} value={option.id}>
						{option.name}
					</option>
				))}
			</select>
			<ChevronDown
				size={13}
				aria-hidden
				className="pointer-events-none absolute right-2"
			/>
		</div>
	);
}

/** The Board toolbar's card filters (#283). */
export function BoardFilterControls({
	filters,
	onChange,
	labelSelectRef,
}: {
	filters: BoardCardFilters;
	onChange: (filters: BoardCardFilters) => void;
	/** Focus lands here after the active filters are cleared. */
	labelSelectRef?: Ref<HTMLSelectElement>;
}) {
	const options = useBoardFilterOptions();
	const set = (key: IdKey) => (value: number | null) =>
		onChange({ ...filters, [key]: value });

	return (
		<div
			role="group"
			aria-label="Filter cards"
			className="grid w-full min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8.75rem),1fr))] gap-2 rounded-lg bg-neutral-100 p-2"
		>
			<FilterSelect
				icon={Tag}
				label="Filter by label"
				anyLabel="Any label"
				options={options.label}
				value={filters.labelId}
				onChange={set("labelId")}
				selectRef={labelSelectRef}
			/>
			<FilterSelect
				icon={UserRound}
				label="Filter by assignee"
				anyLabel="Any assignee"
				options={options.assignee}
				value={filters.assigneeId}
				onChange={set("assigneeId")}
			/>
			<FilterSelect
				icon={Folder}
				label="Filter by project"
				anyLabel="Any project"
				options={options.project}
				value={filters.projectId}
				onChange={set("projectId")}
			/>
			<button
				type="button"
				aria-pressed={filters.dueThisWeek}
				onClick={() =>
					onChange({ ...filters, dueThisWeek: !filters.dueThisWeek })
				}
				className={`${control} inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-2 ${filters.dueThisWeek ? selected : idle}`}
			>
				<CalendarClock size={15} aria-hidden />
				Due this week
			</button>
		</div>
	);
}
