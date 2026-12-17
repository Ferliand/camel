import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api } from "../../api";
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
	const { refreshTick, subscribeCardEvents } = useBoard();
	const { markCardAsRead, subscribeCreated } = useNotificationsContext();
	const marked = useRef(new Set<string>());
	const [localTick, setLocalTick] = useState(0);
	const thread = result.thread;

	useEffect(() => {
		if (cardId === null || workspaceId === null) return;
		return subscribeCardEvents((event) => {
			const eventWorkspaceId = (
				event as typeof event & { workspaceId?: number }
			).workspaceId;
			if (
				event.type === "comment.created" &&
				event.cardId === cardId &&
				eventWorkspaceId === workspaceId
			)
				setLocalTick((tick) => tick + 1);
		});
	}, [workspaceId, cardId, subscribeCardEvents]);

	const identityRef = useRef(0);
	useEffect(() => {
		const identity = ++identityRef.current;
		if (cardId === null || workspaceId === null) return;
		let active = true;
		let running = false;
		let trailing = false;
		const run = async () => {
			if (!active || identityRef.current !== identity) return;
			if (running) {
				trailing = true;
				return;
			}
			running = true;
			do {
				trailing = false;
				try {
					const result = await api.getMessageThread(workspaceId, cardId);
					if (!active || identityRef.current !== identity) break;
					const ok = await markCardAsRead(cardId);
					if (ok && active && identityRef.current === identity)
						onRead(cardId, result.thread.lastComment.id);
				} catch {
					// Live updates are best effort; a later notification can retry.
				}
			} while (trailing && active && identityRef.current === identity);
			running = false;
		};
		const unsubscribe = subscribeCreated((event) => {
			if (
				event.cardId === cardId &&
				(event.type === "mentioned" ||
					event.type === "replied" ||
					event.type === "commented")
			)
				void run();
		});
		return () => {
			active = false;
			unsubscribe();
		};
	}, [workspaceId, cardId, markCardAsRead, onRead, subscribeCreated]);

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
					<h2 className="min-w-0 break-words text-xl font-bold text-ink">
						{thread.title}
					</h2>
					<Link className={buttonSecondaryClass} to={`/board/card/${cardId}`}>
						Open task
					</Link>
				</div>
			</header>
			<CommentsSection
				variant="thread"
				cardId={cardId}
				refreshTick={refreshTick + localTick}
			/>
		</div>
	);
}
