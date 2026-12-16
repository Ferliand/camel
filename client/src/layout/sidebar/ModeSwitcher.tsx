import { LayoutGrid, type LucideIcon, Sparkles } from "lucide-react";
import type { Mode } from "./shared";

interface ModeSwitcherProps {
	mode: Mode;
	onSwitch: (m: Mode) => void;
	/** segmented: wide sidebar; rail: compact icon rail; touch: mobile drawer. */
	variant?: "segmented" | "rail" | "touch";
}

const MODES: { value: Mode; label: string; icon: LucideIcon }[] = [
	{ value: "kanban", label: "Kanban", icon: LayoutGrid },
	{ value: "agent", label: "Agent", icon: Sparkles },
];

const FOCUS_RING =
	"focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Icon-only modes for the compact rail; names come from aria-label. */
function RailModes({ mode, onSwitch }: ModeSwitcherProps) {
	return (
		<div
			role="group"
			aria-label="Mode"
			className="flex flex-col gap-1 rounded-lg bg-body/5 p-0.5"
		>
			{MODES.map(({ value, label, icon: Icon }) => (
				<button
					key={value}
					type="button"
					aria-label={label}
					title={`${label} mode`}
					aria-pressed={mode === value}
					onClick={() => onSwitch(value)}
					className={`grid size-10 place-items-center rounded-md transition-colors ${FOCUS_RING} ${
						mode === value
							? "bg-surface text-body shadow-sm"
							: "text-muted hover:text-body"
					}`}
				>
					<Icon size={16} aria-hidden />
				</button>
			))}
		</div>
	);
}

export function ModeSwitcher({
	mode,
	onSwitch,
	variant = "segmented",
}: ModeSwitcherProps) {
	if (variant === "rail") return <RailModes mode={mode} onSwitch={onSwitch} />;
	const size = variant === "touch" ? "min-h-11 text-sm" : "py-1.5 text-xs";
	return (
		<div
			role="group"
			aria-label="Mode"
			className="relative flex gap-1 rounded-lg bg-body/5 p-1"
		>
			{/* One white fill slides between the two halves (p-1 + gap-1 → each half is 50% − 6px). */}
			<span
				aria-hidden
				data-testid="mode-indicator"
				className="absolute inset-y-1 left-1 w-[calc(50%-0.375rem)] rounded-md bg-surface shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
				style={{
					transform:
						mode === "agent"
							? "translateX(calc(100% + 0.25rem))"
							: "translateX(0)",
				}}
			/>
			{MODES.map(({ value, label }) => (
				<button
					key={value}
					type="button"
					aria-pressed={mode === value}
					onClick={() => onSwitch(value)}
					className={`relative flex-1 rounded-md px-2 font-medium transition-colors ${size} ${FOCUS_RING} ${
						mode === value ? "text-body" : "text-muted hover:text-body"
					}`}
				>
					{label}
				</button>
			))}
		</div>
	);
}
