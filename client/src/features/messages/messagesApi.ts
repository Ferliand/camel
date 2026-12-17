import type { ApiRequest } from "../../shared/apiRequest";
import type { MessageThread, MessageThreadsResponse } from "./messagesTypes";

export function createMessagesApi(request: ApiRequest) {
	return {
		getMessageThread: (workspaceId: number, cardId: number) =>
			request<{ thread: MessageThread }>(
				`/workspaces/${workspaceId}/messages/threads/${cardId}`,
			),
		listMessageThreads: (
			workspaceId: number,
			opts?: { cursor?: number; filter?: "all" | "mentions" | "unread" },
		) => {
			const params = new URLSearchParams();
			if (opts?.filter && opts.filter !== "all")
				params.set("filter", opts.filter);
			if (opts?.cursor !== undefined) params.set("cursor", String(opts.cursor));
			const query = params.size ? `?${params.toString()}` : "";
			return request<MessageThreadsResponse>(
				`/workspaces/${workspaceId}/messages/threads${query}`,
			);
		},
	};
}
