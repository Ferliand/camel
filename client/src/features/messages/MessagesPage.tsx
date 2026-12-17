import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { buttonSecondaryClass } from "../../shared/atomClasses";
import { useWorkspace } from "../../shared/WorkspaceContext";
import { useBoard } from "../board";
import { useNotificationsContext } from "../notifications";
import { MessageThreadRow } from "./MessageThreadRow";
import { ThreadFilterTabs } from "./ThreadFilterTabs";
import { ThreadListSkeleton } from "./ThreadListSkeleton";
import { ThreadPane } from "./ThreadPane";
import { visibleThreads } from "./threadListMerge";
import { useMessageDetailNavigation } from "./useMessageDetailNavigation";
import { useThreadLiveUpdates } from "./useThreadLiveUpdates";
import { useThreads } from "./useThreads";

export function MessagesPage() {
	const { cardId } = useParams();
	const { activeWorkspaceId } = useWorkspace();
	const parsedCardId =
		cardId !== undefined && /^[1-9]\d*$/.test(cardId) ? Number(cardId) : null;
	const { paneRef, onListClickCapture } = useMessageDetailNavigation(cardId);
	const [filter, setFilter] = useState<"all" | "mentions" | "unread">("all");
	const state = useThreads(activeWorkspaceId, filter);
	const threads = visibleThreads(state.threads, filter, parsedCardId);
	const { subscribeCardEvents, connectionRevision } = useBoard();
	const { subscribeCreated } = useNotificationsContext();
	useThreadLiveUpdates({
		workspaceId: activeWorkspaceId,
		openCardId: parsedCardId,
		subscribeCardEvents,
		subscribeCreated,
		connectionRevision,
		loading: state.loading,
		upsert: state.upsert,
		remove: state.remove,
		clearRead: state.clearRead,
		refreshFirstPage: state.refreshFirstPage,
	});
	return (
		<div className="grid min-w-0 gap-6 px-4 py-6 md:grid-cols-[360px_minmax(0,1fr)] md:items-start md:px-6">
			<section
				onClickCapture={onListClickCapture}
				className={`min-w-0 rounded-lg border border-neutral-200 bg-white shadow-sm ${cardId !== undefined ? "hidden md:block" : ""}`}
			>
				<h2 className="sr-only">Messages</h2>
				<div className="border-b border-neutral-200 px-4 py-3">
					<ThreadFilterTabs filter={filter} onChange={setFilter} />
				</div>
				<div
					role="tabpanel"
					id="messages-panel"
					aria-labelledby={`messages-tab-${filter}`}
				>
					{state.loading ? (
						<ThreadListSkeleton />
					) : state.error ? (
						<div className="space-y-3 p-4">
							<p role="alert" className="text-sm text-neutral-600">
								Couldn't load conversations. Check your connection and try
								again.
							</p>
							<button className={buttonSecondaryClass} onClick={state.retry}>
								Try again
							</button>
						</div>
					) : threads.length === 0 ? (
						filter === "unread" && state.hasMore ? null : (
							<p className="p-4 text-sm text-neutral-600">
								{filter === "mentions"
									? "No mentions yet."
									: filter === "unread"
										? "You're all caught up."
										: "No conversations yet."}
							</p>
						)
					) : (
						<ul className="space-y-1 p-2">
							{threads.map((thread) => (
								<MessageThreadRow
									key={thread.cardId}
									thread={thread}
									selected={cardId === String(thread.cardId)}
								/>
							))}
						</ul>
					)}
				</div>
				{state.hasMore && (
					<div className="space-y-2 border-t border-neutral-200 p-4">
						{state.loadMoreError && (
							<p role="alert" className="text-sm text-neutral-600">
								Couldn't load more conversations. Try again.
							</p>
						)}
						<button
							className={buttonSecondaryClass}
							disabled={state.loadingMore}
							onClick={() => void state.loadMore()}
						>
							{state.loadingMore
								? "Loading…"
								: state.loadMoreError
									? "Try again"
									: "Load more"}
						</button>
					</div>
				)}
			</section>
			<div
				ref={paneRef}
				tabIndex={-1}
				className={`min-w-0 w-full rounded-lg border border-neutral-200 bg-white text-sm text-neutral-600 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${cardId === undefined ? "hidden md:block" : ""} md:sticky md:top-6 md:max-h-[calc(100dvh-10rem)] md:overflow-y-auto md:block`}
			>
				{cardId !== undefined ? (
					<>
						<Link
							to="/messages"
							className="flex min-h-11 items-center gap-2 px-6 text-primary-600 md:hidden"
						>
							<ArrowLeft size={16} aria-hidden />
							Back
						</Link>
						<ThreadPane
							key={`${activeWorkspaceId}:${parsedCardId}`}
							workspaceId={activeWorkspaceId}
							cardId={parsedCardId}
							onRead={state.markRead}
						/>
					</>
				) : (
					<div className="p-6">Select a conversation</div>
				)}
			</div>
		</div>
	);
}
