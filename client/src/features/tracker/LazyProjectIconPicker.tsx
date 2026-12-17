import {
	type ComponentType,
	type KeyboardEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import type { ProjectIconPickerProps } from "./ProjectIconPicker";

type PickerModule = { default: ComponentType<ProjectIconPickerProps> };

/**
 * Builds a picker that loads its module on first use. Each instance owns its
 * cache: a success is kept for later mounts; a failure is cleared so "Try
 * again" re-imports. Failures render a local alert instead of throwing.
 */
export function createLazyProjectIconPicker(load: () => Promise<PickerModule>) {
	let loaded: PickerModule["default"] | null = null;
	let pending: Promise<PickerModule> | null = null;

	const loadOnce = () => {
		pending ??= load().catch((err: unknown) => {
			pending = null;
			throw err;
		});
		return pending;
	};

	return function LazyProjectIconPicker(props: ProjectIconPickerProps) {
		const [Picker, setPicker] = useState(() => loaded);
		const [failed, setFailed] = useState(false);
		const [attempt, setAttempt] = useState(0);
		const retryRef = useRef<HTMLButtonElement>(null);

		useEffect(() => {
			if (Picker) return;
			let cancelled = false;
			void attempt;
			loadOnce().then(
				(module) => {
					loaded = module.default;
					if (!cancelled) setPicker(() => module.default);
				},
				() => {
					if (!cancelled) setFailed(true);
				},
			);
			return () => {
				cancelled = true;
			};
		}, [Picker, attempt]);

		useEffect(() => {
			if (failed) retryRef.current?.focus();
		}, [failed]);

		if (Picker) return <Picker {...props} />;

		// Same Escape contract as the picker panel: close only this picker.
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key !== "Escape") return;
			e.preventDefault();
			e.stopPropagation();
			props.onClose();
		};

		if (!failed) {
			return (
				<p
					role="status"
					onKeyDown={handleKeyDown}
					className="mt-2 text-neutral-600 text-sm"
				>
					Loading icons…
				</p>
			);
		}

		return (
			<div
				id={props.id}
				role="alert"
				onKeyDown={handleKeyDown}
				className="mt-2 rounded-md border border-neutral-200 bg-white p-3"
			>
				<p className="text-error-900 text-sm">
					Couldn't load icons. Check your connection and try again.
				</p>
				<div className="mt-2 flex justify-end gap-2">
					<button
						type="button"
						onClick={props.onClose}
						className="rounded-full px-3 py-1.5 text-neutral-600 text-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
					>
						Close icon picker
					</button>
					<button
						ref={retryRef}
						type="button"
						onClick={() => {
							setFailed(false);
							setAttempt((n) => n + 1);
						}}
						className="rounded-full border border-neutral-200 bg-white px-3 py-1.5 font-semibold text-ink text-sm shadow-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
					>
						Try again
					</button>
				</div>
			</div>
		);
	};
}

/**
 * The picker carries the full Lucide name map (~56 KB gzip), so it is only
 * reached through this dynamic import and never joins a page's static graph.
 */
export const LazyProjectIconPicker = createLazyProjectIconPicker(
	() => import("./ProjectIconPicker"),
);
