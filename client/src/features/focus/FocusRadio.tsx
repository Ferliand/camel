import { Pause, Play, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import type { FocusSessionState } from "./focusTypes";
import { useFocusRadio } from "./useFocusRadio";

const RadioContext = createContext<ReturnType<typeof useFocusRadio> | null>(
	null,
);
export function RadioProvider({
	id,
	state,
	children,
}: {
	id?: number;
	state?: FocusSessionState;
	children: ReactNode;
}) {
	const radio = useFocusRadio(id, state);
	return (
		<RadioContext.Provider value={radio}>{children}</RadioContext.Provider>
	);
}
const button =
	"inline-flex size-10 shrink-0 items-center justify-center rounded-full text-primary-700 hover:bg-primary-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
export function FocusRadio() {
	const radio = useContext(RadioContext);
	if (!radio) return null;
	const { enabled, volume, running, title } = radio;
	return (
		<section aria-label="Lo-fi radio" className="mt-8 w-full max-w-xs">
			<div className="flex items-center gap-1 rounded-lg bg-primary-100 p-2">
				<Controls radio={radio}>
					<div className="min-w-0 flex-1">
						<p className="text-sm font-semibold text-neutral-900">
							Lo-fi radio
						</p>
						{enabled && !(running && radio.failed) && (
							<p className="truncate text-xs text-neutral-600">
								{running ? title || "Loading…" : "Plays with timer"}
							</p>
						)}
					</div>
				</Controls>
				<input
					type="range"
					aria-label="Lo-fi volume"
					min={0}
					max={100}
					value={Math.round(volume * 100)}
					onChange={(event) =>
						radio.changeVolume(event.currentTarget.valueAsNumber / 100)
					}
					className="h-10 w-1/4 accent-primary-600 focus-visible:outline-primary-600"
				/>
			</div>
			{enabled && running && radio.failed && (
				<div className="mt-2 flex items-center justify-center gap-2 text-sm">
					<span role="status" className="text-neutral-700">
						Radio unavailable.
					</span>
					<button
						type="button"
						className="rounded-full px-2 py-2 font-medium text-primary-700 hover:bg-primary-100 focus-visible:outline-primary-600"
						onClick={radio.retry}
					>
						Retry radio
					</button>
				</div>
			)}
		</section>
	);
}

type Radio = ReturnType<typeof useFocusRadio>;
function Controls({ radio, children }: { radio: Radio; children?: ReactNode }) {
	const { enabled, muted, volume } = radio;
	const Icon = enabled ? Pause : Play;
	const Sound = muted || volume === 0 ? VolumeX : Volume2;
	return (
		<>
			<button
				type="button"
				className={button}
				aria-label={enabled ? "Pause Lo-fi radio" : "Play Lo-fi radio"}
				onClick={radio.toggle}
			>
				<Icon size={18} fill="currentColor" aria-hidden />
			</button>
			{children}
			<button
				type="button"
				className={button}
				aria-label={muted ? "Unmute Lo-fi radio" : "Mute Lo-fi radio"}
				onClick={radio.toggleMute}
			>
				<Sound size={17} aria-hidden />
			</button>
		</>
	);
}
export function FocusRadioActions({
	layout = "mobile",
}: {
	layout?: "mobile" | "rail" | "desktop";
}) {
	const radio = useContext(RadioContext);
	if (!radio?.running) return null;
	const direction =
		layout === "mobile"
			? ""
			: layout === "rail"
				? "flex-col"
				: "flex-col lg:flex-row";
	return (
		<div
			role="group"
			aria-label="Lo-fi radio"
			className={`flex items-center justify-center ${direction}`}
		>
			<Controls radio={radio} />
			{radio.enabled && radio.failed && (
				<button
					type="button"
					className={button}
					aria-label="Retry radio"
					onClick={radio.retry}
				>
					<RefreshCw size={16} aria-hidden />
				</button>
			)}
		</div>
	);
}
