import { useEffect, useState } from "react";
import { api } from "../../api";
import type { Comment, User } from "../../types";
import { CommentForm } from "./CommentForm";
import { CommentItem } from "./CommentItem";

interface Props {
	workspaceId: number;
	cardId: number;
	currentUser: User;
}

export function CommentList({ workspaceId, cardId, currentUser }: Props) {
	const [comments, setComments] = useState<Comment[] | null>(null);
	const [newComment, setNewComment] = useState("");
	const [editingComment, setEditingComment] = useState<Comment | null>(null);
	const [editContent, setEditContent] = useState("");
	const [submitting, setSubmitting] = useState(false);

	useEffect(() => {
		let active = true;
		api
			.getCardComments(workspaceId, cardId)
			.then((data) => {
				if (active) setComments(data);
			})
			.catch((err) => console.warn("comments fetch failed", err));
		return () => {
			active = false;
		};
	}, [workspaceId, cardId]);

	const reload = () =>
		api.getCardComments(workspaceId, cardId).then(setComments).catch(() => {});

	const handleSubmit = async () => {
		const trimmed = newComment.trim();
		if (!trimmed || submitting) return;
		setSubmitting(true);
		try {
			await api.createCardComment(workspaceId, cardId, { content: trimmed });
			setNewComment("");
			await reload();
		} catch (err) {
			console.warn("comment create failed", err);
		} finally {
			setSubmitting(false);
		}
	};

	const handleEdit = (comment: Comment) => {
		setEditingComment(comment);
		setEditContent(comment.content);
	};

	const handleEditSubmit = async () => {
		if (!editingComment) return;
		const trimmed = editContent.trim();
		if (!trimmed || submitting) return;
		setSubmitting(true);
		try {
			await api.updateCardComment(workspaceId, cardId, editingComment.id, {
				content: trimmed,
				version: undefined,
			});
			setEditingComment(null);
			setEditContent("");
			await reload();
		} catch (err) {
			console.warn("comment update failed", err);
		} finally {
			setSubmitting(false);
		}
	};

	const handleDelete = async (comment: Comment) => {
		try {
			await api.deleteCardComment(workspaceId, cardId, comment.id);
			await reload();
		} catch (err) {
			console.warn("comment delete failed", err);
		}
	};

	return (
		<section
			aria-label="Comments"
			className="border-t border-neutral-200 px-4 py-4"
		>
			<h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-600">
				Comments
			</h3>
			{comments === null && (
				<p className="mt-3 text-sm text-neutral-500">Loading comments...</p>
			)}
			{comments !== null && comments.length === 0 && !editingComment && (
				<p className="mt-3 text-sm text-neutral-500">No comments yet.</p>
			)}
			{comments !== null && comments.length > 0 && (
				<div className="divide-y divide-neutral-100">
					{comments.map((comment) =>
						editingComment?.id === comment.id ? (
							<div key={comment.id} className="py-3">
								<CommentForm
									value={editContent}
									onChange={setEditContent}
									onSubmit={() => void handleEditSubmit()}
									onCancel={() => {
										setEditingComment(null);
										setEditContent("");
									}}
									disabled={submitting}
									placeholder="Edit comment..."
									autoFocus
								/>
							</div>
						) : (
							<CommentItem
								key={comment.id}
								comment={comment}
								currentUser={currentUser}
								onEdit={handleEdit}
								onDelete={handleDelete}
							/>
						),
					)}
				</div>
			)}
			<div className="mt-3">
				<CommentForm
					value={newComment}
					onChange={setNewComment}
					onSubmit={() => void handleSubmit()}
					disabled={submitting}
				/>
			</div>
		</section>
	);
}
