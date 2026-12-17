import type { ApiRequest } from "../../shared/apiRequest";
import type { MessageThreadsResponse } from "./messagesTypes";

export function createMessagesApi(request: ApiRequest) {
	return {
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
