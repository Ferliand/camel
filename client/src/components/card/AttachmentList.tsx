import { File, Image, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { api } from "../../api";
import type { CardAttachment } from "../../types";
import { ImagePreview } from "./ImagePreview";

const IMAGE_MIMES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

function formatSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImage(mimeType: string): boolean {
	return IMAGE_MIMES.includes(mimeType);
}

interface Props {
	attachments: CardAttachment[];
	workspaceId: number;
	cardId: number;
	currentUserId: number;
	onDeleted: (id: number) => void;
}

export function AttachmentList({
	attachments,
	workspaceId,
	cardId,
	currentUserId,
	onDeleted,
}: Props) {
	const [previewImage, setPreviewImage] = useState<{
		src: string;
		alt: string;
	} | null>(null);

	const handleDownload = useCallback(
		async (attachment: CardAttachment) => {
			await api.downloadCardAttachment(
				workspaceId,
				cardId,
				attachment.id,
				attachment.filename,
			);
		},
		[workspaceId, cardId],
	);

	const handleDelete = useCallback(
		async (attachment: CardAttachment) => {
			if (!window.confirm(`Delete "${attachment.filename}"?`)) return;
			await api.deleteCardAttachment(workspaceId, cardId, attachment.id);
			onDeleted(attachment.id);
		},
		[workspaceId, cardId, onDeleted],
	);

	if (attachments.length === 0) {
		return (
			<p className="text-sm text-neutral-500">No attachments yet.</p>
		);
	}

	return (
		<>
			<ul className="divide-y divide-neutral-100 rounded-md border border-neutral-200 bg-neutral-50">
				{attachments.map((a) => (
					<li key={a.id} className="flex items-center gap-2 px-3 py-2">
						<button
							type="button"
							onClick={() =>
								isImage(a.mimeType)
									? setPreviewImage({
											src: `/api/workspaces/${workspaceId}/cards/${cardId}/attachments/${a.id}`,
											alt: a.filename,
										})
									: void handleDownload(a)
							}
							className="flex min-w-0 flex-1 items-center gap-2 text-sm text-neutral-800 hover:text-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
						>
							{isImage(a.mimeType) ? (
								<Image size={14} className="shrink-0 text-primary-600" aria-hidden />
							) : (
								<File size={14} className="shrink-0 text-neutral-500" aria-hidden />
							)}
							<span className="truncate">{a.filename}</span>
							<span className="shrink-0 text-xs text-neutral-500">
								{formatSize(a.size)}
							</span>
						</button>
						{a.uploadedBy === currentUserId && (
							<button
								type="button"
								onClick={() => void handleDelete(a)}
								aria-label={`Delete ${a.filename}`}
								className="shrink-0 rounded p-1 text-neutral-400 hover:bg-error-100 hover:text-error-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
							>
								<Trash2 size={14} aria-hidden />
							</button>
						)}
					</li>
				))}
			</ul>
			{previewImage && (
				<ImagePreview
					src={previewImage.src}
					alt={previewImage.alt}
					onClose={() => setPreviewImage(null)}
				/>
			)}
		</>
	);
}
