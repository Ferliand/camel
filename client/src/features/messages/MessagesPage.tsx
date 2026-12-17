import { useParams } from "react-router";
import { buttonSecondaryClass } from "../../shared/atomClasses";
import { useWorkspace } from "../../shared/WorkspaceContext";
import { MessageThreadRow } from "./MessageThreadRow";
import { useThreads } from "./useThreads";

export function MessagesPage() {
	const { cardId } = useParams();
	const { activeWorkspaceId } = useWorkspace();
	const state = useThreads(activeWorkspaceId);
	return (
		<div className="grid min-w-0 gap-6 px-4 py-6 md:grid-cols-[360px_minmax(0,1fr)] md:items-start md:px-6">
			<section className="min-w-0 rounded-lg border border-neutral-200 bg-white shadow-sm">
				<h2 className="border-b border-neutral-200 px-4 py-4 text-xl font-bold text-ink">
					Messages
				</h2>
				{state.loading ? (
					<p role="status" className="p-4 text-sm text-neutral-600">
						Loading conversations…
					</p>
				) : state.error ? (
					<div className="space-y-3 p-4">
						<p role="alert" className="text-sm text-neutral-600">
							Couldn't load conversations. Check your connection and try again.
						</p>
						<button className={buttonSecondaryClass} onClick={state.retry}>
							Try again
						</button>
					</div>
				) : state.threads.length === 0 ? (
					<p className="p-4 text-sm text-neutral-600">No conversations yet.</p>
				) : (
					<ul className="space-y-1 p-2">
						{state.threads.map((thread) => (
							<MessageThreadRow
								key={thread.cardId}
								thread={thread}
								selected={cardId === String(thread.cardId)}
							/>
						))}
					</ul>
				)}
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
			<div className="hidden min-h-40 rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-600 shadow-sm md:block">
				Select a conversation
			</div>
		</div>
	);
}
