import { X } from "lucide-react";
import { memo, useEffect } from "react";
import { SHORTCUTS } from "../hooks/useKeyboardShortcuts";

interface Props {
	open: boolean;
	onClose: () => void;
}

export const KeyboardShortcutsHelp = memo(function KeyboardShortcutsHelp({
	open,
	onClose,
}: Props) {
	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onClose]);

	if (!open) return null;

	return (
		<>
			{/* Backdrop */}
			<div
				className="fixed inset-0 z-50 bg-black/30"
				onClick={onClose}
				aria-hidden
			/>

			{/* Dialog */}
			<div className="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-neutral-200 bg-white p-4 shadow-lg">
				<div className="mb-3 flex items-center justify-between">
					<h2 className="text-sm font-semibold text-neutral-900">
						Keyboard Shortcuts
					</h2>
					<button
						onClick={onClose}
						className="rounded p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700"
						aria-label="Close"
					>
						<X size={14} />
					</button>
				</div>

				<ul className="space-y-1.5">
					{SHORTCUTS.map(({ key, description }) => (
						<li key={key} className="flex items-center justify-between gap-6">
							<span className="text-xs text-neutral-600">{description}</span>
							<kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-neutral-300 bg-neutral-100 px-1.5 font-mono text-[10px] font-medium text-neutral-700">
								{key}
							</kbd>
						</li>
					))}
				</ul>
			</div>
		</>
	);
});
