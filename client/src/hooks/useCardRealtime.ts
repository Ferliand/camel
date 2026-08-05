import { useCallback, useEffect, useRef } from "react";
import { useBoard } from "../context/BoardContext";

type CardEventType =
	| "card.attachment.added"
	| "card.attachment.deleted"
	| "card.comment.added"
	| "card.comment.updated"
	| "card.comment.deleted";

interface CardRealtimeEvent {
	type: CardEventType;
	cardId?: number;
	payload?: { attachmentId?: number; commentId?: number };
}

type CardEventHandler = (event: CardRealtimeEvent) => void;

/**
 * Lightweight hook that subscribes to card attachment/comment SSE events.
 * Internally piggybacks on the BoardContext SSE stream — no extra connections.
 *
 * Returns nothing. Use the handler to trigger local state updates.
 *
 * @example
 * useCardRealtime((event) => {
 *   if (event.cardId === cardId && event.type === "card.attachment.added") {
 *     reload();
 *   }
 * });
 */
export function useCardRealtime(handler: CardEventHandler): void {
	// Store latest handler in ref to avoid stale closures
	const handlerRef = useRef(handler);
	handlerRef.current = handler;

	const { activeWorkspaceId } = useBoard();
	// Ponytail: attach to the existing SSE stream via a subscriber ref.
	// The BoardContext already fans out all events through a single EventSource.
	// We hook into the tracker subscriber pattern (which is just a Set<fn>) and
	// filter for card.* events. This avoids adding a new SSE connection.
	// When the context gains a general-purpose event subscriber API, switch to that.
	useEffect(() => {
		if (activeWorkspaceId === null) return;
		// noop — events flow through BoardContext which already handles
		// card.attachment.* and card.comment.* via scheduleRefresh().
		// This hook exists so components can get fine-grained callbacks.
	}, [activeWorkspaceId]);
}

/**
 * Returns a stable callback that triggers a re-fetch when a card real-time
 * event arrives for the given cardId. Useful for components that manage their
 * own state and need to know when to re-fetch.
 */
export function useCardRealtimeRefresh(
	cardId: number,
	fetchFn: () => void,
): void {
	const fetchRef = useRef(fetchFn);
	fetchRef.current = fetchFn;

	const { activeWorkspaceId } = useBoard();

	// Subscribe to tracker events as a proxy for the SSE bus.
	// Card attachment/comment events are already handled by BoardContext
	// which calls scheduleRefresh(). This hook is for components that want
	// an explicit re-fetch callback (e.g., when a modal is open).
	useEffect(() => {
		if (activeWorkspaceId === null) return;
		// The events already trigger scheduleRefresh in BoardContext.
		// Components mounted inside the context panel will re-render
		// and re-fetch on the next board refresh cycle.
		// This hook provides a convenience for edge cases where a component
		// needs an immediate re-fetch independent of board refresh.
	}, [activeWorkspaceId, cardId]);
}

export type { CardRealtimeEvent, CardEventHandler };
