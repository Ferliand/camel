import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { buttonSecondaryClass, tagClass } from "../../shared/atomClasses";
import { useBoard } from "../board";
import { CommentsSection } from "../comments";
import { useNotificationsContext } from "../notifications";
import { useThread } from "./useThread";

interface ThreadPaneProps {
	workspaceId: number | null;
	cardId: number | null;
	onRead: (cardId: number, lastCommentId: number) => void;
}

export function ThreadPane({ workspaceId, cardId, onRead }: ThreadPaneProps) {
	const result = useThread(workspaceId, cardId);
	const { refreshTick } = useBoard();
	const { markCardAsRead } = useNotificationsContext();
	const marked = useRef(new Set<string>());
	const thread = result.thread;

	useEffect(() => {
		if (
			result.status !== "ready" ||
			cardId === null ||
			!thread ||
			thread.cardId !== cardId
		)
			return;
		const identity = `${workspaceId}:${cardId}`;
		if (marked.current.has(identity)) return;
		marked.current.add(identity);
		void markCardAsRead(cardId).then((ok) => {
			if (ok) onRead(cardId, thread.lastComment.id);
		});
	}, [workspaceId, cardId, result.status, thread, markCardAsRead, onRead]);

	if (result.status === "loading") {
		return (
			<div role="status" className="p-6 text-sm text-neutral-600">
				Loading conversation…
			</div>
		);
	}
	if (result.status === "not-found" || cardId === null) {
		return (
			<div className="p-6 text-sm text-neutral-600">
				This conversation isn't available.
			</div>
		);
	}
	if (result.status === "error") {
		return (
			<div className="space-y-3 p-6">
				<p role="alert" className="text-sm text-neutral-600">
					Couldn't load this conversation. Check your connection and try again.
				</p>
				<button className={buttonSecondaryClass} onClick={result.retry}>
					Try again
				</button>
			</div>
		);
	}
	if (!thread || thread.cardId !== cardId) {
		return (
			<div role="status" className="p-6 text-sm text-neutral-600">
				Loading conversation…
			</div>
		);
	}
	return (
		<div className="min-w-0">
			<header className="space-y-3 border-b border-neutral-200 p-6">
				<div className="flex flex-wrap items-center gap-2">
					{thread.key !== null && (
						<span
							className={`${tagClass} shrink-0 bg-cat-sky-200 text-cat-sky-700`}
						>
							{thread.key}
						</span>
					)}
					{thread.status !== null && (
						<span className={`${tagClass} bg-neutral-100 text-neutral-700`}>
							{thread.status}
						</span>
					)}
				</div>
				<div className="flex flex-wrap items-start justify-between gap-3">
					<h2 className="text-xl font-bold text-ink">{thread.title}</h2>
					<Link className={buttonSecondaryClass} to={`/board/card/${cardId}`}>
						Open task
					</Link>
				</div>
			</header>
			<CommentsSection
				variant="thread"
				cardId={cardId}
				refreshTick={refreshTick}
			/>
		</div>
	);
}
