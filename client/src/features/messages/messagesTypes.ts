export interface MessageThread {
	cardId: number;
	key: string | null;
	title: string;
	status: string | null;
	commentCount: number;
	unread: boolean;
	mentioned: boolean;
	lastComment: {
		id: number;
		excerpt: string;
		createdAt: string;
		author: { id: number; username: string | null; displayName: string } | null;
	};
}

export interface MessageThreadsResponse {
	threads: MessageThread[];
	nextCursor: number | null;
}
