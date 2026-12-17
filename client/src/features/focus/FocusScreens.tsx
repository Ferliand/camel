import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

// Shared chrome for the full-screen focus surface (FocusPage).

export const exitButtonClass =
	"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-neutral-600 transition-colors duration-150 ease-out hover:bg-neutral-200 hover:text-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

export const focusLoadingScreen = (
	<div className="focus-field flex min-h-full items-center justify-center px-6">
		<p className="text-sm text-neutral-500">Loading…</p>
	</div>
);

export function BackBar({
	label,
	onBack,
}: {
	label: string;
	onBack: () => void;
}) {
	return (
		<div className="flex shrink-0 items-center px-4 py-4 md:px-6">
			<button
				type="button"
				onClick={onBack}
				className={`-ml-2.5 ${exitButtonClass}`}
			>
				<ArrowLeft size={15} aria-hidden />
				{label}
			</button>
		</div>
	);
}

export function errorScreen(message: string, onBack: () => void) {
	return (
		<div className="focus-field flex min-h-full flex-col items-center justify-center gap-5 px-6">
			<p className="max-w-[46ch] rounded-md border border-error-500 bg-error-100 px-4 py-3 text-center text-sm text-error-900">
				{message}
			</p>
			<button type="button" onClick={onBack} className={exitButtonClass}>
				<ArrowLeft size={15} aria-hidden />
				Back to board
			</button>
		</div>
	);
}

export function pickerScreen(backBar: ReactNode, body: ReactNode) {
	return (
		<div className="focus-field flex min-h-full flex-col">
			{backBar}
			<div className="flex flex-1 flex-col items-center px-6 pt-[12vh] pb-20">
				{body}
			</div>
		</div>
	);
}
