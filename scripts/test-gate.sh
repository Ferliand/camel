#!/usr/bin/env bash
# Run the full default test suite behind a machine-wide lock so parallel
# worktrees never run `npm run test` at the same time (CPU contention).
# The lock lives in the shared git common dir, so every worktree sees it.
set -euo pipefail

common_dir="$(cd "$(git rev-parse --git-common-dir)" && pwd)"
lock="$common_dir/camel-full-test.lock"

if ! mkdir "$lock" 2>/dev/null; then
	holder_pid="$(cat "$lock/pid" 2>/dev/null || true)"
	if [ -n "$holder_pid" ] && kill -0 "$holder_pid" 2>/dev/null; then
		echo "Full test suite already running (pid $holder_pid) in: $(cat "$lock/path" 2>/dev/null || echo '?')" >&2
		echo "Wait for it to finish, then retry. Run focused tests meanwhile." >&2
		exit 75
	fi
	echo "Removing stale test lock (pid ${holder_pid:-unknown} is gone)." >&2
	rm -rf "$lock"
	mkdir "$lock"
fi

echo "$$" >"$lock/pid"
pwd >"$lock/path"
trap 'rm -rf "$lock"' EXIT INT TERM

npm run test
