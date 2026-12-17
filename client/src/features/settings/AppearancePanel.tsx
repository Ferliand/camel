import { Monitor, Moon, Sun } from "lucide-react";
import { compactLevels, useCompactLevel } from "./CompactLevelProvider";
import { useTheme } from "./ThemeProvider";

const modes = [
	{ value: "light", label: "Light", Icon: Sun },
	{ value: "dark", label: "Dark", Icon: Moon },
	{ value: "system", label: "System", Icon: Monitor },
] as const;

function ThemePreview({ pastel }: { pastel: boolean }) {
	const frame = pastel ? "#fae5e4" : "light-dark(#f5f5f7,#000)";
	const panel = pastel ? "white" : "light-dark(white,#1c1c1e)";
	const card = pastel ? "white" : "light-dark(white,#363638)";
	const ink = pastel ? "#302946" : "light-dark(#1d1d1f,#f5f5f7)";
	const action = pastel ? ink : "light-dark(#0071e3,#0a84ff)";
	const columns = ["#e6e1ff", "#ffdfd4", "#d6edff"];
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 224 124"
			className="w-full rounded-sm border border-line"
		>
			<rect width="224" height="124" fill={frame} />
			<circle cx="14" cy="15" r="5" fill={action} />
			<rect x="24" y="13" width="23" height="4" rx="2" fill={ink} />
			<rect
				x="6"
				y="32"
				width="47"
				height="14"
				rx="4"
				fill={pastel ? "#ede9ff" : action}
			/>
			{[39, 56, 73, 90].map((y) => (
				<rect
					key={y}
					x="12"
					y={y - 1.5}
					width={y === 73 ? 22 : 31}
					height="3"
					rx="1.5"
					fill={!pastel && y === 39 ? "white" : ink}
					opacity={y === 39 ? 1 : 0.45}
				/>
			))}
			<rect
				x="59"
				y={pastel ? 5 : 0}
				width={pastel ? 160 : 165}
				height={pastel ? 114 : 124}
				rx={pastel ? 10 : 0}
				fill={panel}
			/>
			<rect x="69" y="17" width="38" height="6" rx="2" fill={ink} />
			<rect x="180" y="14" width="29" height="11" rx="6" fill={action} />
			{[0, 1, 2].map((i) => (
				<g key={i} transform={`translate(${69 + i * 48} 35)`}>
					<rect
						width="44"
						height={i === 1 ? 51 : 75}
						rx={pastel ? 7 : 3}
						fill={pastel ? columns[i] : "light-dark(#eeeef1,#121214)"}
					/>
					<rect
						x="5"
						y="7"
						width="22"
						height="3"
						rx="1.5"
						fill={ink}
						opacity=".7"
					/>
					{(i === 1 ? [16] : [16, 45]).map((y) => (
						<g key={y}>
							<rect
								x="4"
								y={y}
								width="36"
								height="25"
								rx={pastel ? 5 : 2}
								fill={card}
							/>
							<rect
								x="8"
								y={y + 5}
								width="22"
								height="3"
								rx="1.5"
								fill={ink}
								opacity=".6"
							/>
							<rect
								x="8"
								y={y + 14}
								width="12"
								height="5"
								rx="2.5"
								fill={pastel ? "#ffbdd2" : action}
								opacity=".75"
							/>
						</g>
					))}
				</g>
			))}
		</svg>
	);
}

export function AppearancePanel() {
	const { theme, setTheme } = useTheme();
	return (
		<div className="space-y-6">
			<CompactLevelPicker />
			<fieldset className="min-w-0">
				<legend className="text-md font-semibold text-content">Theme</legend>
				<div className="mt-3 grid grid-cols-2 gap-3">
					{(["pastel", "apple"] as const).map((value) => (
						<label
							key={value}
							className="min-w-0 cursor-pointer rounded-md border border-line bg-surface p-2 text-sm text-content has-checked:border-focus has-checked:bg-selected has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
						>
							<ThemePreview pastel={value === "pastel"} />
							<span className="mt-2 flex items-center gap-2 px-1 pb-1 font-semibold">
								<input
									type="radio"
									name="appearance-theme"
									value={value}
									checked={theme === value}
									onChange={() => setTheme(value)}
									className="size-4 accent-action"
								/>
								{value === "pastel" ? "Pastel" : "Apple"}
							</span>
						</label>
					))}
				</div>
				<p className="mt-3 text-sm text-muted">
					Pastel uses light mode. Apple supports light, dark, and system
					settings.
				</p>
			</fieldset>
			{theme === "apple" && <ModePicker />}
		</div>
	);
}

function ModePicker() {
	const { mode, setMode } = useTheme();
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

function CompactLevelPicker() {
	const { level, setLevel } = useCompactLevel();
	if (!setLevel) return null;
	return (
		<fieldset className="min-w-0">
			<legend className="text-md font-semibold text-content">
				Compact Level
			</legend>
			<p id="compact-description" className="mt-1 text-sm text-muted">
				Choose which empty fields appear on Kanban cards in this workspace. This
				setting is saved in this browser.
			</p>
			<div className="mt-3 grid grid-cols-3 gap-2">
				{compactLevels.map((option) => (
					<label
						key={option}
						className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-surface py-3 text-sm font-medium text-label has-checked:border-focus has-checked:bg-selected has-checked:text-selected-text has-focus-visible:outline-2 has-focus-visible:outline-focus"
					>
						<input
							className="size-4 accent-action"
							type="radio"
							name="compact-level"
							aria-describedby="compact-description"
							value={option}
							checked={level === option}
							onChange={() => setLevel(option)}
						/>
						{option}
					</label>
				))}
			</div>
			<p className="mt-2 text-sm text-muted" aria-live="polite">
				{
					{
						Low: "Show all empty fields.",
						Medium: "Show only empty priority, assignee, and due date fields.",
						High: "Hide all empty fields.",
					}[level]
				}
			</p>
		</fieldset>
	);
}
