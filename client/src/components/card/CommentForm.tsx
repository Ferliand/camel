import { Send, X } from "lucide-react";
import { useCallback, useRef } from "react";

interface Props {
	value: string;
	onChange: (value: string) => void;
	onSubmit: () => void;
	onCancel?: () => void;
	disabled?: boolean;
	placeholder?: string;
	autoFocus?: boolean;
}

export function CommentForm({
	value,
	onChange,
	onSubmit,
	onCancel,
	disabled,
	placeholder = "Write a comment...",
	autoFocus,
}: Props) {
	const textareaRef = useRef<HTMLTextAreaElement>(null);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent<HTMLTextAreaElement>) => {
			if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
				e.preventDefault();
				if (value.trim() && !disabled) onSubmit();
			}
			if (e.key === "Escape" && onCancel) {
				e.preventDefault();
				onCancel();
			}
		},
		[value, disabled, onSubmit, onCancel],
	);

	return (
		<div className="flex items-end gap-2">
			<textarea
				ref={textareaRef}
				className="min-h-[38px] max-h-32 flex-1 resize-none rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-500 hover:border-neutral-400 focus:border-primary-600 focus:shadow-[0_0_0_3px_oklch(55%_0.076_250_/_0.15)] focus:outline-none"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				onKeyDown={handleKeyDown}
				placeholder={placeholder}
				disabled={disabled}
				autoFocus={autoFocus}
				rows={1}
				aria-label="Comment text"
			/>
			{onCancel && (
				<button
					type="button"
					onClick={onCancel}
					disabled={disabled}
					className="shrink-0 rounded-md border border-neutral-300 bg-neutral-100 px-2 py-2 text-neutral-600 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-50"
					aria-label="Cancel"
				>
					<X size={14} aria-hidden />
				</button>
			)}
			<button
				type="button"
				onClick={onSubmit}
				disabled={disabled || !value.trim()}
				className="shrink-0 rounded-md bg-primary-600 px-2.5 py-2 text-white shadow-sm hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-50"
				aria-label="Submit comment"
			>
				<Send size={14} aria-hidden />
			</button>
		</div>
	);
}
