#!/usr/bin/env bash
# Run the full default test suite behind a machine-wide lock so parallel
# worktrees never run the full suite at the same time (CPU contention).
# The lock lives in the shared git common dir, so every worktree sees it.
#
# Usage: scripts/test-gate.sh [command...]   (default: npm run test)
# Exit: the command's own exit code; 75 if another run holds the lock;
# 130 on Ctrl-C / SIGTERM.
set -euo pipefail

if [ $# -eq 0 ]; then
	set -- npm run test
fi

# Already inside a gate (CAMEL_TEST_GATE_HELD = holder pid, still alive):
# run directly instead of deadlocking on our own lock. A stale or inherited
# marker whose pid is gone is ignored.
if [ -n "${CAMEL_TEST_GATE_HELD:-}" ] && kill -0 "$CAMEL_TEST_GATE_HELD" 2>/dev/null; then
	exec "$@"
fi

common_dir="$(cd "$(git rev-parse --git-common-dir)" && pwd)"
lock="$common_dir/camel-full-test.lock"

tries=0
until mkdir "$lock" 2>/dev/null; do
	holder_pid="$(cat "$lock/pid" 2>/dev/null || true)"
	if [ -z "$holder_pid" ]; then
		# Lock just created, pid not written yet: give the holder a moment.
		tries=$((tries + 1))
		if [ "$tries" -le 10 ]; then
			sleep 0.2
			continue
		fi
	elif kill -0 "$holder_pid" 2>/dev/null; then
		echo "Full test suite already running (pid $holder_pid) in: $(cat "$lock/path" 2>/dev/null || echo '?')" >&2
		echo "Wait for it to finish, then retry. Run focused tests meanwhile." >&2
		echo "If that pid is not a test run (pid reused), remove $lock by hand." >&2
		exit 75
	fi
	echo "Removing stale test lock (pid ${holder_pid:-unknown} is gone)." >&2
	# Atomic takeover: only one waiter wins the rename.
	if mv "$lock" "$lock.stale.$$" 2>/dev/null; then
		rm -rf "$lock.stale.$$"
	fi
	tries=0
done

echo "$$" >"$lock/pid"
pwd >"$lock/path"
trap 'rm -rf "$lock"' EXIT
trap 'exit 130' INT TERM

# Not exec: the shell must stay alive so the EXIT trap releases the lock.
CAMEL_TEST_GATE_HELD="$$" "$@"
