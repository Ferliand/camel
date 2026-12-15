import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import {
	nextStep,
	type QueueAction,
	type QueueState,
	queueReducer,
} from "./queuedSaveModel";

interface Options<T> {
	/** The saved value from props. */
	current: T;
	/** Stable key for `current`, so a new array with the same items is no change. */
	currentKey: string;
	equals: (a: T, b: T) => boolean;
	/** Resolves "saved" on success; anything else (or a throw) drops the queue. */
	save: (next: T) => Promise<unknown>;
}

/**
 * Saves every change at once, one request at a time. A change made while a
 * save is in flight waits for it, then goes out once with the latest `save`
 * closure — and so the card version from the refreshed board, since saveCard
 * awaits its refresh. That freshness relies on React committing the refresh
 * before the next send; if it ever loses the race, the server's version lock
 * answers 409 and the queue is dropped (saveCard toasts and refreshes).
 *
 * Accepted edges: a change reverted during a flight while the refresh failed
 * shows props until the next refresh; a save that never settles keeps `busy`;
 * an unsent change is dropped when the component unmounts.
 */
export function useQueuedSave<T>({
	current,
	currentKey,
	equals,
	save,
}: Options<T>) {
	const [state, dispatch] = useReducer(
		queueReducer as (s: QueueState<T>, a: QueueAction<T>) => QueueState<T>,
		{ desired: null, sent: null, inFlight: false },
	);
	const saveRef = useRef(save);
	const currentRef = useRef(current);
	const equalsRef = useRef(equals);
	const mountedRef = useRef(false);
	const sendingRef = useRef(false);

	useLayoutEffect(() => {
		saveRef.current = save;
		currentRef.current = current;
		equalsRef.current = equals;
	});

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: currentKey stands in for `current`; save/equals are read from refs so a send always uses the latest closure.
	useEffect(() => {
		if (sendingRef.current) return;
		const step = nextStep(state, currentRef.current, equalsRef.current);
		if (step === null) return;
		if (step.kind === "clear") {
			dispatch({ type: "clear" });
			return;
		}
		const next = step.value;
		sendingRef.current = true;
		dispatch({ type: "send" });
		let saved = false;
		const settle = () => {
			sendingRef.current = false;
			if (!mountedRef.current) return;
			dispatch({ type: "settled", saved, equals: equalsRef.current });
		};
		try {
			saveRef.current(next).then((result) => {
				saved = result === "saved";
				settle();
			}, settle);
		} catch {
			settle();
		}
	}, [state.desired, state.inFlight, currentKey]);

	return {
		selected: state.desired ?? current,
		update: (fn: (prev: T) => T) =>
			dispatch({ type: "update", fn, base: currentRef.current }),
		busy: state.inFlight || state.desired !== null,
	};
}
