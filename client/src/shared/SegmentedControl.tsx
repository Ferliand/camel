/** Small segmented button group (one pressed at a time). */
export function SegmentedControl<T extends string | number>({
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: Array<{ value: T; label: string }>;
	value: T;
	onChange: (value: T) => void;
}) {
	return (
		<div
			role="group"
			aria-label={label}
			className="inline-flex w-fit items-center gap-0.5 rounded-lg border border-line bg-subtle p-0.5"
		>
			{options.map((option) => {
				const active = option.value === value;
				return (
					<button
						key={String(option.value)}
						type="button"
						aria-pressed={active}
						onClick={() => onChange(option.value)}
						className={`rounded-md px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
							active
								? "bg-surface font-medium text-selected-text shadow-sm"
								: "text-muted hover:text-body"
						}`}
					>
						{option.label}
					</button>
				);
			})}
		</div>
	);
}
