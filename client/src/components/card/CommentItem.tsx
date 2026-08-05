import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Comment, User } from "../../types";
import { formatRelativeTime } from "../../types";

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "?";
	if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
	return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isEdited(comment: Comment): boolean {
	return comment.updatedAt !== comment.createdAt;
}

interface Props {
	comment: Comment;
	currentUser: User;
	onEdit: (comment: Comment) => void;
	onDelete: (comment: Comment) => void;
}

export function CommentItem({ comment, currentUser, onEdit, onDelete }: Props) {
	const [confirmDelete, setConfirmDelete] = useState(false);
	const isAuthor = comment.authorId === currentUser.id;

	return (
		<div className="group flex gap-3 py-3">
			<span
				className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-800"
				aria-hidden
			>
				{initials(comment.authorName)}
			</span>
			<div className="min-w-0 flex-1">
				<div className="flex items-baseline gap-2">
					<span className="text-sm font-medium text-neutral-900">
						{comment.authorName}
					</span>
					<time
						dateTime={comment.createdAt}
						className="text-xs text-neutral-400"
						title={new Date(comment.createdAt).toLocaleString()}
					>
						{formatRelativeTime(comment.createdAt)}
					</time>
					{isEdited(comment) && (
						<span className="text-xs text-neutral-400 italic">(edited)</span>
					)}
				</div>
				<pre className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-700">
					{comment.content}
				</pre>
				{isAuthor && (
					<div className="mt-1 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
						<button
							type="button"
							onClick={() => onEdit(comment)}
							className="rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
							aria-label="Edit comment"
						>
							<Pencil size={13} aria-hidden />
						</button>
						{confirmDelete ? (
							<>
								<span className="text-xs text-neutral-500">Delete?</span>
								<button
									type="button"
									onClick={() => {
										setConfirmDelete(false);
										onDelete(comment);
									}}
									className="rounded px-1.5 py-0.5 text-xs font-medium text-error-500 hover:bg-error-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
								>
									Yes
								</button>
								<button
									type="button"
									onClick={() => setConfirmDelete(false)}
									className="rounded px-1.5 py-0.5 text-xs font-medium text-neutral-500 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
								>
									No
								</button>
							</>
						) : (
							<button
								type="button"
								onClick={() => setConfirmDelete(true)}
								className="rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-error-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
								aria-label="Delete comment"
							>
								<Trash2 size={13} aria-hidden />
							</button>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
