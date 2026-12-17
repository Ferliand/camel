import { Pause, Play, Volume2, VolumeX } from "lucide-react";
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
	const { enabled, volume, muted, running, title } = radio;
	const Icon = enabled ? Pause : Play;
	const Sound = muted || volume === 0 ? VolumeX : Volume2;
	return (
		<section aria-label="Lo-fi radio" className="mt-8 w-full max-w-xs">
			<div className="flex items-center gap-1 rounded-lg bg-primary-100 p-2">
				<button
					type="button"
					className={button}
					aria-label={enabled ? "Pause Lo-fi radio" : "Play Lo-fi radio"}
					onClick={radio.toggle}
				>
					<Icon size={18} fill="currentColor" aria-hidden />
				</button>
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold text-neutral-900">Lo-fi radio</p>
					{enabled && !(running && radio.failed) && (
						<p className="truncate text-xs text-neutral-600">
							{running ? title || "Loading…" : "Plays with timer"}
						</p>
					)}
				</div>
				<button
					type="button"
					className={button}
					aria-label={muted ? "Unmute Lo-fi radio" : "Mute Lo-fi radio"}
					onClick={radio.toggleMute}
				>
					<Sound size={17} aria-hidden />
				</button>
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
