import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

const modes = [
	{ value: "light", label: "Light", Icon: Sun },
	{ value: "dark", label: "Dark", Icon: Moon },
	{ value: "system", label: "System", Icon: Monitor },
] as const;

export function AppearancePanel() {
	const { theme, mode, setMode } = useTheme();
	if (theme === "pastel")
		return <p className="text-sm text-muted">Pastel uses light mode.</p>;
	return (
		<fieldset className="min-w-0">
			<legend className="text-md font-semibold text-content">Color mode</legend>
			<p className="mt-1 text-sm text-muted" id="mode-description">
				Choose a mode for this browser. System follows your device’s appearance.
			</p>
			<div className="mt-4 grid grid-cols-3 gap-2 md:gap-3">
				{modes.map(({ value, label, Icon }) => (
					<label
						key={value}
						className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-md border border-line bg-surface py-4 text-sm font-medium text-label has-checked:border-focus has-checked:bg-selected has-checked:text-selected-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
					>
						<Icon size={22} aria-hidden />
						{label}
						<input
							type="radio"
							name="color-mode"
							aria-describedby="mode-description"
							value={value}
							checked={mode === value}
							onChange={() => setMode(value)}
							className="size-4 accent-action"
						/>
					</label>
				))}
			</div>
		</fieldset>
	);
}
