/** The fixed status slots shared by board columns and tracker vocabulary. */
export const STATUS_SLOTS = [
	"backlog",
	"todo",
	"in_progress",
	"done",
	"canceled",
] as const;

export type StatusSlot = (typeof STATUS_SLOTS)[number];
export type ColumnStatusSlot = Exclude<StatusSlot, "canceled">;

/** A Board column's configured status role; Done is carried by `is_done`. */
export type ColumnStatusRole = "backlog" | "todo" | "in_progress";

export interface ColumnStatusInput {
	id: number;
	position: number;
	is_done: boolean;
	status_role: ColumnStatusRole;
}

export interface StatusVocabularyInput {
	id: number;
	kind: string;
	slot: StatusSlot | null;
}

function compareColumns(
	left: ColumnStatusInput,
	right: ColumnStatusInput,
): number {
	const positionDifference = left.position - right.position;
	if (positionDifference !== 0) return positionDifference;
	return left.id - right.id;
}

/**
 * Map each column id to its fixed status slot from its saved role (#284).
 *
 * A Done column maps to done whatever its stored role; position is ignored,
 * so reordering, adding, or deleting other columns never changes a slot.
 */
export function mapColumnSlots(
	columns: readonly ColumnStatusInput[],
): Map<number, ColumnStatusSlot> {
	const mapped = new Map<number, ColumnStatusSlot>();
	for (const column of columns) {
		mapped.set(column.id, column.is_done ? "done" : column.status_role);
	}
	return mapped;
}

/**
 * First column by (position, id) whose effective slot is `slot` — the stable
 * destination when several columns share a role.
 */
export function firstColumnForSlot(
	columns: readonly ColumnStatusInput[],
	slot: ColumnStatusSlot,
): number | undefined {
	const slots = mapColumnSlots(columns);
	return [...columns]
		.sort(compareColumns)
		.find((column) => slots.get(column.id) === slot)?.id;
}

/** Decision D2: entering any slot except backlog starts the work clock. */
export function columnStartsWork(
	column: Pick<ColumnStatusInput, "is_done" | "status_role">,
): boolean {
	return column.is_done || column.status_role !== "backlog";
}

/** Resolve a fixed status vocabulary id without consulting display metadata. */
export function statusIdForSlot(
	rows: readonly StatusVocabularyInput[],
	slot: StatusSlot,
): number | null {
	return (
		rows.find((row) => row.kind === "status" && row.slot === slot)?.id ?? null
	);
}
