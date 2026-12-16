import { useEffect, useRef } from "react";
import { PopoverShell } from "./shared";

interface SignOutPopoverProps {
	open: boolean;
	onConfirm: () => void;
	onCancel: () => void;
	placement?: "right" | "top";
}

export function SignOutPopover({
	open,
	onConfirm,
	onCancel,
	placement = "right",
}: SignOutPopoverProps) {
	const cancelRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (open) {
			const timer = setTimeout(() => cancelRef.current?.focus(), 0);
			return () => clearTimeout(timer);
		}
	}, [open]);

	return (
		<PopoverShell
			open={open}
			onCancel={onCancel}
			placement={placement}
			ariaLabel="Confirm sign out"
		>
			<p className="text-sm font-medium text-label">Sign out?</p>
			<p className="mt-1 text-xs text-disabled">
				You will be logged out of your account.
			</p>
			<div className="mt-3 flex gap-2">
				<button
					ref={cancelRef}
					onClick={onCancel}
					className="flex-1 rounded-pill px-2.5 py-1.5 text-sm font-medium text-muted hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
				>
					Cancel
				</button>
				<button
					onClick={onConfirm}
					className="flex-1 bg-error-500 px-2.5 py-1.5 text-sm text-on-action font-semibold rounded-pill shadow-sm transition-[background-color,box-shadow,translate] hover:bg-error-900 hover:shadow-md hover:-translate-y-px motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
				>
					Sign out
				</button>
			</div>
		</PopoverShell>
	);
}
