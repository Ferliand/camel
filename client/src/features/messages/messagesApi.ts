import type { ApiRequest } from "../../shared/apiRequest";
import type { MessageThreadsResponse } from "./messagesTypes";

export function createMessagesApi(request: ApiRequest) {
	return {
		listMessageThreads: (workspaceId: number, opts?: { cursor?: number }) => {
			const query = opts?.cursor === undefined ? "" : `?cursor=${opts.cursor}`;
			return request<MessageThreadsResponse>(
				`/workspaces/${workspaceId}/messages/threads${query}`,
			);
		},
	};
}
