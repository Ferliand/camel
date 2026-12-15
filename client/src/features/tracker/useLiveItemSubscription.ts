import { type MutableRefObject, useEffect } from "react";
import { api } from "../../api";
import {
	createLiveItemHandler,
	type LiveItemEvent,
} from "./trackerLiveItemEvent";
import type { WorkItem } from "./trackerTypes";

export interface LiveItemSubscriptionOptions {
	workspaceId: number | null;
	subscribeTrackerEvents?: (
		handler: (event: LiveItemEvent) => void,
	) => () => void;
	itemsRef: MutableRefObject<WorkItem[]>;
	updateItems: (updater: (prev: WorkItem[]) => WorkItem[]) => void;
	deletedKeysRef: MutableRefObject<Set<string>>;
	hasPending: (key: string) => boolean;
	loadData: () => Promise<boolean>;
	/** Sees each event first; return true when it handled the event itself. */
	intercept?: (event: LiveItemEvent) => boolean;
}

/**
 * Patches a work-item list in place from live events, one fetch per changed
 * item, and reloads only for events it cannot patch. A workspace switch or
 * unmount disposes the handler so late responses are dropped.
 */
export function useLiveItemSubscription({
	workspaceId,
	subscribeTrackerEvents,
	itemsRef,
	updateItems,
	deletedKeysRef,
	hasPending,
	loadData,
	intercept,
}: LiveItemSubscriptionOptions): void {
	// biome-ignore lint/correctness/useExhaustiveDependencies: workspaceId is the intentional trigger
	useEffect(() => {
		deletedKeysRef.current.clear();
	}, [workspaceId, deletedKeysRef]);

	useEffect(() => {
		if (!subscribeTrackerEvents || workspaceId === null) return;
		const wsId = workspaceId;
		const live = createLiveItemHandler({
			itemsRef,
			updateItems,
			deletedKeys: deletedKeysRef.current,
			hasPending,
			loadData,
			fetchItem: (key) => api.getWorkItem(wsId, key),
		});
		const unsubscribe = subscribeTrackerEvents((event) => {
			if (intercept?.(event)) return;
			live.handle(event);
		});
		return () => {
			unsubscribe();
			live.dispose();
		};
	}, [
		subscribeTrackerEvents,
		workspaceId,
		itemsRef,
		updateItems,
		deletedKeysRef,
		hasPending,
		loadData,
		intercept,
	]);
}
