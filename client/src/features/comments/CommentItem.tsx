import { formatRelativeTime } from "../../shared/formatting";
import { UserAvatar } from "../../shared/UserAvatar";
import type { CardComment } from "./commentTypes";

/** One comment in full: author, time, the whole body and its images. */
export function CommentItem({
	comment,
	variant = "default",
}: {
	comment: CardComment;
	variant?: "default" | "thread";
}) {
	const name = comment.author?.displayName ?? "Someone";
	if (variant === "thread") {
		return (
			<div className="flex items-start gap-3">
				<UserAvatar userId={comment.author?.id ?? null} name={name} size={32} />
				<div className="min-w-0 flex-1">
					<div className="mb-1 flex items-baseline justify-between gap-4">
						<span className="font-medium text-neutral-900">{name}</span>
						<time
							dateTime={comment.createdAt}
							className="shrink-0 tabular-nums text-xs text-neutral-600"
						>
							{formatRelativeTime(comment.createdAt)}
						</time>
					</div>
					<div className="rounded-lg bg-neutral-100 p-3">
						<p className="whitespace-pre-wrap break-words leading-snug text-neutral-700">
							{comment.body}
						</p>
						{comment.attachments.length > 0 && (
							<div className="mt-2 flex flex-wrap gap-2">
								{comment.attachments.map((a, i) => (
									<a
										key={a.id}
										href={a.originalUrl}
										target="_blank"
										rel="noreferrer"
									>
										<img
											src={a.thumbnailUrl}
											alt={`Image ${i + 1} from ${name}`}
											className="h-20 w-20 rounded-md border border-neutral-200 object-cover"
										/>
									</a>
								))}
							</div>
						)}
					</div>
				</div>
			</div>
		);
	}
	return (
		<>
			<div className="flex items-baseline justify-between gap-4">
				<span className="font-medium text-neutral-900">{name}</span>
				<time
					dateTime={comment.createdAt}
					className="shrink-0 tabular-nums text-xs text-neutral-600"
				>
					{formatRelativeTime(comment.createdAt)}
				</time>
			</div>
			<p className="mt-1 whitespace-pre-wrap break-words leading-snug text-neutral-700">
				{comment.body}
			</p>
			{comment.attachments.length > 0 && (
				<div className="mt-2 flex flex-wrap gap-2">
					{comment.attachments.map((a, i) => (
						<a key={a.id} href={a.originalUrl} target="_blank" rel="noreferrer">
							<img
								src={a.thumbnailUrl}
								alt={`Image ${i + 1} from ${name}`}
								className="h-20 w-20 rounded-md border border-neutral-200 object-cover"
							/>
						</a>
					))}
				</div>
			)}
		</>
	);
}
