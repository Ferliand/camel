/**
 * The save queue behind useQueuedSave, without React: the reducer and the
 * decision its effect makes. Kept React-free so it can be tested in Node.
 */

export interface QueueState<T> {
	/** The value the user wants; null when it matches what is saved. */
	desired: T | null;
	/** The value of the save in flight. */
	sent: T | null;
	inFlight: boolean;
}

export type QueueAction<T> =
	| { type: "update"; fn: (prev: T) => T; base: T }
	| { type: "send" }
	| { type: "clear" }
	| { type: "settled"; saved: boolean; equals: (a: T, b: T) => boolean };

export function queueReducer<T>(
	state: QueueState<T>,
	action: QueueAction<T>,
): QueueState<T> {
	switch (action.type) {
		case "update":
			return { ...state, desired: action.fn(state.desired ?? action.base) };
		case "send":
			return { ...state, sent: state.desired, inFlight: true };
		case "clear":
			return { ...state, desired: null };
		case "settled": {
			const unchanged =
				state.desired === null ||
				state.sent === null ||
				action.equals(state.desired, state.sent);
			// Only a change made while the save was in flight is sent again.
			const keep = action.saved && !unchanged;
			return {
				desired: keep ? state.desired : null,
				sent: null,
				inFlight: false,
			};
		}
	}
}

export type QueueStep<T> =
	| { kind: "send"; value: T }
	| { kind: "clear" }
	| null;

/**
 * What the queue does next: nothing while a save is in flight or nothing is
 * wanted, drop a wish that already matches the saved value, otherwise send it.
 */
export function nextStep<T>(
	state: QueueState<T>,
	current: T,
	equals: (a: T, b: T) => boolean,
): QueueStep<T> {
	if (state.inFlight || state.desired === null) return null;
	if (equals(state.desired, current)) return { kind: "clear" };
	return { kind: "send", value: state.desired };
}
