import type { DBExecutor } from "../db/kysely.js";
import { getCardAssigneeIds, syncCardAssignees } from "./card-assignees.js";

export type TrackerItemAssignee = {
	id: number;
	username: string;
	displayName: string;
};

/** Tracker items are column-less cards rows, so assignees live in card_assignees. */
export async function getTrackerItemAssigneeIds(
	dbExec: DBExecutor,
	trackerItemId: number,
): Promise<number[]> {
	return getCardAssigneeIds(dbExec, trackerItemId);
}

export async function syncTrackerItemAssignees(
	dbExec: DBExecutor,
	trackerItemId: number,
	assigneeIds: number[],
): Promise<{ prev: number[]; added: number[]; removed: number[] }> {
	return syncCardAssignees(dbExec, trackerItemId, assigneeIds);
}
