// @vitest-environment node
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propertyParams } from "../../shared/propertyParams.test-support";
import { nextStep, type QueueState, queueReducer } from "./queuedSaveModel";

// Model-based property tests for the save queue behind useQueuedSave (#318).
// A simulator plays the hook's role: React re-runs the hook's effect whenever
// `desired`, `inFlight` or the props key change, and every clear or send
// changes one of them, so running nextStep to a fixpoint after each command is
// what the effect does. `sendingRef` (the gap before `inFlight` commits) is not
// modelled: the model applies a send at once. useQueuedSave.test.tsx keeps the
// React wiring: batching, throws, unmount and StrictMode.
// Replay a failure with FC_SEED=<seed> FC_PATH=<path>.

type Ids = number[];

/** Order-insensitive equality, like the chips' equals (ids are unique). */
function sameSet(a: Ids, b: Ids): boolean {
	const sortedA = [...a].sort((x, y) => x - y);
	const sortedB = [...b].sort((x, y) => x - y);
	return a.length === b.length && sortedA.every((id, i) => id === sortedB[i]);
}

/** A chip click: add the id when absent, remove it when present. */
function toggle(ids: Ids, id: number): Ids {
	return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

type Refresh = "with" | "after" | "never";
type Command =
	| { kind: "burst"; ids: number[] }
	| {
			kind: "settle";
			result: "saved" | "conflict" | "error";
			refresh: Refresh;
	  }
	| { kind: "refresh" };

const ids = fc.uniqueArray(fc.integer({ min: 1, max: 5 }), { maxLength: 5 });
const burst = fc
	.array(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 3 })
	.map((list): Command => ({ kind: "burst", ids: list }));
const refresh = fc.constant<Command>({ kind: "refresh" });

function commands(
	results: fc.Arbitrary<"saved" | "conflict" | "error">,
	refreshes: fc.Arbitrary<Refresh>,
) {
	const settle = fc
		.tuple(results, refreshes)
		.map(
			([result, how]): Command => ({ kind: "settle", result, refresh: how }),
		);
	return fc.array(fc.oneof(burst, settle, refresh), { maxLength: 30 });
}

/**
 * Runs one command sequence. Safety invariants always hold. With
 * `checkView`, every settle refreshes props in the same batch, as saveCard
 * does by awaiting its refresh, so the selection must always show the user's
 * intent. With `drain`, every save succeeds and nothing may be lost.
 *
 * Without that batching the documented edge appears: a change reverted
 * during a flight equals the stale props, is cleared, and the server keeps
 * the earlier set. So `after` and `never` refreshes are checked for safety
 * only.
 */
function simulate(
	initial: Ids,
	list: Command[],
	{ checkView, drain }: { checkView: boolean; drain: boolean },
) {
	let state: QueueState<Ids> = { desired: null, sent: null, inFlight: false };
	let props = initial;
	let server = initial;
	let intent = initial;

	const fixpoint = () => {
		for (let i = 0; i < 10; i++) {
			const step = nextStep(state, props, sameSet);
			if (step === null) return;
			if (step.kind === "clear") {
				state = queueReducer(state, { type: "clear" });
				continue;
			}
			// S1: one save at a time. S2: never send what props already hold.
			expect(state.inFlight).toBe(false);
			expect(sameSet(step.value, props)).toBe(false);
			state = queueReducer(state, { type: "send" });
		}
		throw new Error("the queue did not settle within 10 steps");
	};

	const settle = (saved: boolean, how: Refresh) => {
		if (!state.inFlight) return;
		if (saved) server = [...new Set(state.sent ?? [])].sort((a, b) => a - b);
		state = queueReducer(state, { type: "settled", saved, equals: sameSet });
		// S3 and S4, on the reducer output before the effect runs again.
		expect(state.sent).toBeNull();
		expect(state.inFlight).toBe(false);
		if (!saved) expect(state.desired).toBeNull();
		if (how === "with") props = server;
		if (how === "after") {
			fixpoint();
			props = server;
		}
		fixpoint();
		// A dropped queue shows props again.
		if (!saved) intent = props;
	};

	for (const command of list) {
		if (command.kind === "burst") {
			const seen = state.desired ?? props;
			for (const id of command.ids) {
				state = queueReducer(state, {
					type: "update",
					fn: (prev) => toggle(prev, id),
					base: props,
				});
			}
			intent = command.ids.reduce(toggle, seen);
			fixpoint();
		} else if (command.kind === "settle") {
			settle(command.result === "saved", command.refresh);
		} else {
			props = server;
			fixpoint();
		}
		// S6: the selection the chip shows is what the user asked for.
		if (checkView) expect(sameSet(state.desired ?? props, intent)).toBe(true);
	}

	if (drain) {
		for (let i = 0; i < 10 && state.inFlight; i++) settle(true, "with");
		// S5 and liveness: the queue goes idle with the user's last set saved.
		const busy = state.inFlight || state.desired !== null;
		expect(busy).toBe(false);
		expect(sameSet(server, intent)).toBe(true);
	}
}

describe("save queue model", () => {
	it("keeps one save in flight and drops the queue on any failure", () => {
		fc.assert(
			fc.property(
				ids,
				commands(
					fc.constantFrom("saved", "conflict", "error"),
					fc.constantFrom<Refresh>("with", "after", "never"),
				),
				(initial, list) =>
					simulate(initial, list, { checkView: false, drain: false }),
			),
			propertyParams({ seed: 318_201, numRuns: 100 }),
		);
	});

	it("always shows the user's intent when refreshes land with results", () => {
		fc.assert(
			fc.property(
				ids,
				commands(
					fc.constantFrom("saved", "conflict", "error"),
					fc.constant<Refresh>("with"),
				),
				(initial, list) =>
					simulate(initial, list, { checkView: true, drain: false }),
			),
			propertyParams({ seed: 318_202, numRuns: 100 }),
		);
	});

	it("saves the user's last set when every save succeeds", () => {
		fc.assert(
			fc.property(
				ids,
				commands(fc.constant("saved"), fc.constant<Refresh>("with")),
				(initial, list) =>
					simulate(initial, list, { checkView: true, drain: true }),
			),
			propertyParams({ seed: 318_203, numRuns: 100 }),
		);
	});
});
