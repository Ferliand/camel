import { useTaskMetadataCatalogs } from "../../shared/TaskMetadataCatalogProvider";

export interface BoardFilterOption {
	id: number;
	name: string;
	/** A label's stored colour; chips map it to the category palette. */
	colour?: string;
}

export interface BoardFilterOptions {
	label: BoardFilterOption[];
	assignee: BoardFilterOption[];
	project: BoardFilterOption[];
}

/** The labels, members and projects a Board filter can pick from (#283). */
export function useBoardFilterOptions(): BoardFilterOptions {
	const catalogs = useTaskMetadataCatalogs();
	const ready = <T>(entry: { status: string; items?: T[] }) =>
		entry.status === "ready" ? (entry.items ?? []) : [];
	return {
		label: ready(catalogs.label),
		assignee: ready(catalogs.assignee).map((member) => ({
			id: member.userId,
			name: member.displayName,
		})),
		project: ready(catalogs.project),
	};
}

/** A filter's option name, or "Unavailable" when the catalog lacks it. */
export function boardFilterOptionName(
	options: BoardFilterOption[],
	id: number,
): string {
	return options.find((option) => option.id === id)?.name ?? "Unavailable";
}
