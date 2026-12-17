import { Link } from "react-router";
import { tagClass } from "../../shared/atomClasses";
import { formatRelativeTime } from "../../shared/formatting";
import { UserAvatar } from "../../shared/UserAvatar";
import type { MessageThread } from "./messagesTypes";

export function MessageThreadRow({
	thread,
	selected,
}: {
	thread: MessageThread;
	selected: boolean;
}) {
	const author = thread.lastComment.author;
	const name =
		author === null
			? "Former member"
			: author.displayName || author.username || "Unknown";
	return (
		<li>
			<Link
				to={`/messages/${thread.cardId}`}
				data-thread-row={thread.cardId}
				aria-current={selected ? "page" : undefined}
				className={`flex min-w-0 gap-3 rounded-lg p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${selected ? "bg-primary-100" : "hover:bg-neutral-100"}`}
			>
				<UserAvatar userId={author?.id ?? null} name={name} size={40} />
				<div className="min-w-0 flex-1">
					<div className="flex min-w-0 items-center gap-2">
						<span className="truncate font-bold text-ink">{name}</span>
						<time
							dateTime={thread.lastComment.createdAt}
							className="ml-auto shrink-0 text-[0.8125rem] text-neutral-600"
						>
							{formatRelativeTime(thread.lastComment.createdAt)}
						</time>
					</div>
					<div className="flex min-w-0 items-center gap-2">
						{thread.key !== null && (
							<span
								className={`${tagClass} shrink-0 bg-cat-sky-200 text-cat-sky-700`}
							>
								{thread.key}
							</span>
						)}
						<span className="truncate text-sm text-ink">{thread.title}</span>
					</div>
					<div className="flex min-w-0 items-center gap-2">
						<span className="truncate text-[0.8125rem] text-neutral-600">
							{thread.lastComment.excerpt}
						</span>
						{thread.unread && (
							<span
								className={`h-2 w-2 shrink-0 rounded-full ${selected ? "bg-cat-peach-700" : "bg-cat-peach-500"}`}
							>
								<span className="sr-only">Unread</span>
							</span>
						)}
					</div>
				</div>
			</Link>
		</li>
	);
}
