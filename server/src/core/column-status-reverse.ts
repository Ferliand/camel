import {
	type ColumnStatusInput,
	type ColumnStatusSlot,
	firstColumnForSlot,
	mapColumnSlots,
} from "./column-status-map.js";

/**
 * Resolve the destination column when a board card's status slot changes from
 * Tracker or My Work (#284).
 *
 * A card already in a column whose effective slot matches stays put; otherwise
 * the first matching column by (position, id) is used. Returns null when the
 * card should stay in its current column (canceled slot) and "unmappable" when
 * no column on the board has the requested slot.
 */
export function resolveColumnForStatusChange(
	currentColumnId: number,
	targetSlot: ColumnStatusSlot | "canceled",
	columns: readonly ColumnStatusInput[],
): number | null | "unmappable" {
	if (targetSlot === "canceled") {
		return null;
	}
	if (mapColumnSlots(columns).get(currentColumnId) === targetSlot) {
		return currentColumnId;
	}
	return firstColumnForSlot(columns, targetSlot) ?? "unmappable";
}
