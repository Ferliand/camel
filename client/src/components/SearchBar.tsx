import { Search, X } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useBoard } from "../context/BoardContext";
import type { Card } from "../types";

export type FilterState = {
	search: string;
	assigneeId: number | null;
	overdueOnly: boolean;
	hasDueDate: boolean;
};

interface Props {
	value: FilterState;
	onChange: (filter: FilterState) => void;
}

export function useCardFilter() {
	const { columns } = useBoard();
	const [filter, setFilter] = useState<FilterState>({
		search: "",
		assigneeId: null,
		overdueOnly: false,
		hasDueDate: false,
	});

	const filteredColumns = columns?.map((col) => ({
		...col,
		cards: col.cards.filter((card) => matchesFilter(card, filter)),
	})) ?? [];

	return { filter, setFilter, filteredColumns };
}

function todayISO(): string {
	const d = new Date();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${d.getFullYear()}-${m}-${day}`;
}

function matchesFilter(card: Card, filter: FilterState): boolean {
	// Search by title
	if (filter.search) {
		const query = filter.search.toLowerCase();
		if (!card.title.toLowerCase().includes(query)) {
			return false;
		}
	}

	// Filter by assignee
	if (filter.assigneeId !== null) {
		if (!card.assignees.some((a) => a.id === filter.assigneeId)) {
			return false;
		}
	}

	// Filter overdue
	if (filter.overdueOnly) {
		const today = todayISO();
		if (!card.dueDate || card.dueDate >= today || card.doneAt !== null) {
			return false;
		}
	}

	// Filter has due date
	if (filter.hasDueDate) {
		if (!card.dueDate) {
			return false;
		}
	}

	return true;
}

export const SearchBar = memo(function SearchBar({ value, onChange }: Props) {
	const { presence } = useBoard();
	const inputRef = useRef<HTMLInputElement>(null);
	const [showFilters, setShowFilters] = useState(false);

	// Keyboard shortcut: "/" to focus search
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
				const target = e.target as HTMLElement;
				if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
				e.preventDefault();
				inputRef.current?.focus();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const handleSearchChange = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			onChange({ ...value, search: e.target.value });
		},
		[value, onChange],
	);

	const handleClear = useCallback(() => {
		onChange({ search: "", assigneeId: null, overdueOnly: false, hasDueDate: false });
		setShowFilters(false);
	}, [onChange]);

	const handleAssigneeChange = useCallback(
		(e: React.ChangeEvent<HTMLSelectElement>) => {
			const id = e.target.value === "" ? null : Number(e.target.value);
			onChange({ ...value, assigneeId: id });
		},
		[value, onChange],
	);

	const handleOverdueToggle = useCallback(() => {
		onChange({ ...value, overdueOnly: !value.overdueOnly });
	}, [value, onChange]);

	const handleHasDueDateToggle = useCallback(() => {
		onChange({ ...value, hasDueDate: !value.hasDueDate });
	}, [value, onChange]);

	const hasActiveFilters =
		value.assigneeId !== null || value.overdueOnly || value.hasDueDate;

	return (
		<div className="flex items-center gap-2">
			<div className="relative flex-1 max-w-xs">
				<Search
					size={14}
					className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400"
					aria-hidden
				/>
				<input
					ref={inputRef}
					type="text"
					value={value.search}
					onChange={handleSearchChange}
					placeholder="Search cards... ( / )"
					className="w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-8 pr-2 text-xs text-neutral-900 placeholder:text-neutral-500 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
				/>
				{value.search && (
					<button
						onClick={() => onChange({ ...value, search: "" })}
						className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:text-neutral-600"
						aria-label="Clear search"
					>
						<X size={12} />
					</button>
				)}
			</div>

			<button
				onClick={() => setShowFilters(!showFilters)}
				className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
					hasActiveFilters
						? "bg-primary-100 text-primary-700"
						: "text-neutral-600 hover:bg-neutral-100"
				}`}
			>
				Filter
				{hasActiveFilters && (
					<span className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] text-white">
						{[value.assigneeId !== null, value.overdueOnly, value.hasDueDate].filter(Boolean).length}
					</span>
				)}
			</button>

			{(value.search || hasActiveFilters) && (
				<button
					onClick={handleClear}
					className="text-xs text-neutral-500 hover:text-neutral-700"
				>
					Clear
				</button>
			)}

			{showFilters && (
				<div className="absolute top-full left-0 z-50 mt-1 w-64 rounded-md border border-neutral-200 bg-white p-3 shadow-lg">
					<div className="space-y-3">
						<div>
							<label className="block text-xs font-medium text-neutral-700 mb-1">
								Assignee
							</label>
							<select
								value={value.assigneeId ?? ""}
								onChange={handleAssigneeChange}
								className="w-full rounded-md border border-neutral-200 px-2 py-1.5 text-xs text-neutral-900 focus:border-primary-500 focus:outline-none"
							>
								<option value="">All assignees</option>
								{presence.map((user) => (
									<option key={user.id} value={user.id}>
										{user.displayName}
									</option>
								))}
							</select>
						</div>

						<div className="flex items-center gap-2">
							<input
								type="checkbox"
								id="overdue-only"
								checked={value.overdueOnly}
								onChange={handleOverdueToggle}
								className="h-3.5 w-3.5 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
							/>
							<label
								htmlFor="overdue-only"
								className="text-xs text-neutral-700"
							>
								Overdue only
							</label>
						</div>

						<div className="flex items-center gap-2">
							<input
								type="checkbox"
								id="has-due-date"
								checked={value.hasDueDate}
								onChange={handleHasDueDateToggle}
								className="h-3.5 w-3.5 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
							/>
							<label
								htmlFor="has-due-date"
								className="text-xs text-neutral-700"
							>
								Has due date
							</label>
						</div>
					</div>
				</div>
			)}
		</div>
	);
});
