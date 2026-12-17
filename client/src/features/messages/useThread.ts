import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { ApiError } from "../../shared/apiRequest";
import type { MessageThread } from "./messagesTypes";

export type ThreadStatus = "loading" | "ready" | "not-found" | "error";

export function useThread(workspaceId: number | null, cardId: number | null) {
	const [state, setState] = useState<{
		status: ThreadStatus;
		thread: MessageThread | null;
	}>({ status: cardId === null ? "not-found" : "loading", thread: null });
	const [retryKey, setRetryKey] = useState(0);
	const retry = useCallback(() => setRetryKey((key) => key + 1), []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: retryKey intentionally refetches the thread.
	useEffect(() => {
		if (cardId === null) {
			setState({ status: "not-found", thread: null });
			return;
		}
		if (workspaceId === null) {
			setState({ status: "loading", thread: null });
			return;
		}
		let active = true;
		setState({ status: "loading", thread: null });
		void api
			.getMessageThread(workspaceId, cardId)
			.then(({ thread }) => {
				if (active) setState({ status: "ready", thread });
			})
			.catch((error: unknown) => {
				if (!active) return;
				setState({
					status:
						error instanceof ApiError && error.status === 404
							? "not-found"
							: "error",
					thread: null,
				});
			});
		return () => {
			active = false;
		};
	}, [workspaceId, cardId, retryKey]);

	return { ...state, retry };
}
