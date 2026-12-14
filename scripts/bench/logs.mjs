// Per-step log helpers for scripts/bench.mjs (issue #317). Pure, no I/O.
import { redact } from "./parse.mjs";
import { stripAnsi } from "./profile.mjs";

export const LOG_TAIL_LINES = 40;

const safe = (part) => String(part).replace(/[^\w.-]/g, "-");

/** `<scenario>[-<lane>]-t<trial>-<label>.log`, filesystem-safe. */
export function stepLogName({ scenario, lane, trial, label }) {
	const parts = [scenario, ...(lane ? [lane] : []), `t${trial}`, label];
	return `${parts.map(safe).join("-")}.log`;
}

/** Last `lines` lines of a step log, ANSI stripped, then redacted. */
export function logTail(text, ctx, lines = LOG_TAIL_LINES) {
	const all = stripAnsi(text).replace(/\n+$/, "").split("\n");
	return redact(all.slice(-lines).join("\n"), ctx);
}
