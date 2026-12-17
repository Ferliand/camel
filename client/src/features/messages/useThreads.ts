import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { MessageThread } from "./messagesTypes";

export function useThreads(workspaceId: number | null) {
	const [threads, setThreads] = useState<MessageThread[]>([]);
	const [loading, setLoading] = useState(workspaceId !== null);
	const [error, setError] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const [loadMoreError, setLoadMoreError] = useState(false);
	const [nextCursor, setNextCursor] = useState<number | null>(null);
	const [retryKey, setRetryKey] = useState(0);
	const scope = useRef(0);
	const morePending = useRef(false);
	const retry = useCallback(() => setRetryKey((v) => v + 1), []);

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
			.listMessageThreads(workspaceId)
			.then((data) => {
				if (scope.current !== current) return;
				setThreads(data.threads);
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
	}, [workspaceId, retryKey]);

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
			});
			if (scope.current !== current) return;
			setThreads((previous) => {
				const seen = new Set(previous.map((thread) => thread.cardId));
				return [
					...previous,
					...data.threads.filter((thread) => !seen.has(thread.cardId)),
				];
			});
			setNextCursor(data.nextCursor);
		} catch {
			if (scope.current === current) setLoadMoreError(true);
		} finally {
			if (scope.current === current) {
				morePending.current = false;
				setLoadingMore(false);
			}
		}
	}, [workspaceId, nextCursor]);

	return {
		threads,
		loading,
		error,
		loadingMore,
		loadMoreError,
		hasMore: nextCursor !== null,
		retry,
		loadMore,
	};
}
