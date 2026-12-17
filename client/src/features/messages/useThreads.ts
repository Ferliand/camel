import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { MessageThread } from "./messagesTypes";
import { appendPage, mergePage, upsertThread } from "./threadListMerge";

export type ThreadFilter = "all" | "mentions" | "unread";

export function useThreads(
	workspaceId: number | null,
	filter: ThreadFilter = "all",
) {
	const [threads, setThreads] = useState<MessageThread[]>([]);
	const [loading, setLoading] = useState(workspaceId !== null);
	const [error, setError] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const [loadMoreError, setLoadMoreError] = useState(false);
	const [nextCursor, setNextCursor] = useState<number | null>(null);
	const [retryKey, setRetryKey] = useState(0);
	const scope = useRef(0);
	const readThrough = useRef({
		key: `${workspaceId}:${filter}`,
		ids: new Map<number, number>(),
	});
	const readScopeKey = `${workspaceId}:${filter}`;
	if (readThrough.current.key !== readScopeKey)
		readThrough.current = { key: readScopeKey, ids: new Map() };
	const morePending = useRef(false);
	const retry = useCallback(() => setRetryKey((v) => v + 1), []);
	const applyReadThrough = useCallback(
		(rows: MessageThread[]) =>
			rows.map((row) => {
				const lastReadId = readThrough.current.ids.get(row.cardId);
				return lastReadId !== undefined && row.lastComment.id <= lastReadId
					? { ...row, unread: false }
					: row;
			}),
		[],
	);
	const markRead = useCallback(
		(cardId: number, lastCommentId: number) => {
			readThrough.current.ids.set(cardId, lastCommentId);
			setThreads((rows) => applyReadThrough(rows));
		},
		[applyReadThrough],
	);
	const remove = useCallback(
		(cardId: number) =>
			setThreads((rows) => rows.filter((row) => row.cardId !== cardId)),
		[],
	);
	const clearRead = useCallback((cardId: number) => {
		readThrough.current.ids.delete(cardId);
	}, []);
	const upsert = useCallback(
		(row: MessageThread) => {
			const adjusted = applyReadThrough([row])[0]!;
			setThreads((rows) => upsertThread(rows, adjusted, filter));
		},
		[applyReadThrough, filter],
	);
	const refreshFirstPage = useCallback(async () => {
		if (workspaceId === null) return;
		const current = scope.current;
		const snapshot = Math.max(
			0,
			...threadsRef.current.map((row) => row.lastComment.id),
		);
		try {
			const data = await api.listMessageThreads(workspaceId, { filter });
			if (scope.current !== current) return;
			const incoming = applyReadThrough(data.threads);
			const lowest = Math.min(...incoming.map((row) => row.lastComment.id));
			if (data.nextCursor !== null && incoming.length && lowest > snapshot) {
				setThreads(incoming);
				setNextCursor(data.nextCursor);
			} else {
				setThreads((rows) => mergePage(rows, incoming));
			}
		} catch {
			/* Live refresh failures do not change list error state. */
		}
	}, [workspaceId, filter, applyReadThrough]);
	const threadsRef = useRef(threads);
	threadsRef.current = threads;

	// biome-ignore lint/correctness/useExhaustiveDependencies: retryKey intentionally reloads the first page.
	useEffect(() => {
		const current = ++scope.current;
		setThreads([]);
		setNextCursor(null);
		setError(false);
		setLoadMoreError(false);
		setLoading(workspaceId !== null);
		setLoadingMore(false);
		morePending.current = false;
		if (workspaceId === null) return;
		void api
			.listMessageThreads(workspaceId, { filter })
			.then((data) => {
				if (scope.current !== current) return;
				setThreads((rows) => mergePage(rows, applyReadThrough(data.threads)));
				setNextCursor(data.nextCursor);
			})
			.catch(() => {
				if (scope.current === current) setError(true);
			})
			.finally(() => {
				if (scope.current === current) setLoading(false);
			});
		return () => {
			if (scope.current === current) scope.current++;
		};
	}, [workspaceId, filter, retryKey, applyReadThrough]);

	const loadMore = useCallback(async () => {
		if (workspaceId === null || nextCursor === null || morePending.current)
			return;
		const current = scope.current;
		morePending.current = true;
		setLoadingMore(true);
		setLoadMoreError(false);
		try {
			const data = await api.listMessageThreads(workspaceId, {
				cursor: nextCursor,
				filter,
			});
			if (scope.current !== current) return;
			setThreads((previous) =>
				appendPage(previous, applyReadThrough(data.threads)),
			);
			setNextCursor(data.nextCursor);
		} catch {
			if (scope.current === current) setLoadMoreError(true);
		} finally {
			if (scope.current === current) {
				morePending.current = false;
				setLoadingMore(false);
			}
		}
	}, [workspaceId, filter, nextCursor, applyReadThrough]);

	return {
		threads,
		loading,
		error,
		loadingMore,
		loadMoreError,
		hasMore: nextCursor !== null,
		retry,
		loadMore,
		markRead,
		upsert,
		remove,
		clearRead,
		refreshFirstPage,
	};
}
