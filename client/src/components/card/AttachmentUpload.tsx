import { Paperclip, Upload } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { api } from "../../api";
import type { CardAttachment } from "../../types";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

interface Props {
	workspaceId: number;
	cardId: number;
	onUploaded: (attachment: CardAttachment) => void;
}

export function AttachmentUpload({ workspaceId, cardId, onUploaded }: Props) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const [progress, setProgress] = useState(0);
	const [error, setError] = useState<string | null>(null);

	const handleFiles = useCallback(
		async (files: FileList | null) => {
			if (!files || files.length === 0) return;
			setError(null);

			for (const file of Array.from(files)) {
				if (file.size > MAX_FILE_SIZE) {
					setError(`${file.name} exceeds 10MB limit`);
					return;
				}
			}

			setUploading(true);
			setProgress(0);

			try {
				for (const file of Array.from(files)) {
					const attachment = await api.uploadCardAttachment(
						workspaceId,
						cardId,
						file,
						setProgress,
					);
					onUploaded(attachment);
				}
			} catch (err) {
				setError(err instanceof Error ? err.message : "Upload failed");
			} finally {
				setUploading(false);
				setProgress(0);
				if (inputRef.current) inputRef.current.value = "";
			}
		},
		[workspaceId, cardId, onUploaded],
	);

	return (
		<div className="flex items-center gap-2">
			<input
				ref={inputRef}
				type="file"
				multiple
				className="hidden"
				onChange={(e) => void handleFiles(e.target.files)}
			/>
			<button
				type="button"
				onClick={() => inputRef.current?.click()}
				disabled={uploading}
				className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-neutral-100 px-2.5 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-200 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
				aria-label="Upload attachment"
			>
				{uploading ? (
					<Upload size={14} className="animate-spin" aria-hidden />
				) : (
					<Paperclip size={14} aria-hidden />
				)}
				{uploading ? `${progress}%` : "Attach"}
			</button>
			{error && (
				<span className="text-xs text-error-600" role="alert">
					{error}
				</span>
			)}
		</div>
	);
}
