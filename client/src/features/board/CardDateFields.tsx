import { inputBaseClass, inputOkClass } from "../../shared/atomClasses";

function DateRow({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string | null;
	onChange: (value: string | null) => void;
}) {
	return (
		<label className="flex min-w-0 flex-col gap-1">
			<span className="text-sm font-medium text-neutral-700">{label}</span>
			<input
				type="date"
				className={`min-h-9 min-w-0 w-full px-2 py-1 text-sm ${inputBaseClass} ${inputOkClass}`}
				value={value ?? ""}
				onChange={(e) =>
					onChange(e.target.value === "" ? null : e.target.value)
				}
			/>
		</label>
	);
}

/**
 * A card's start and due dates as native date inputs, which keyboard users
 * can edit directly. The Start row appears only with `onStartDateChange`.
 */
export default function CardDateFields({
	startDate = null,
	onStartDateChange,
	dueDate = null,
	onDueDateChange,
}: {
	startDate?: string | null;
	onStartDateChange?: (startDate: string | null) => void;
	dueDate?: string | null;
	onDueDateChange: (dueDate: string | null) => void;
}) {
	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-x-3 gap-y-2">
			{onStartDateChange && (
				<DateRow
					label="Start date"
					value={startDate}
					onChange={onStartDateChange}
				/>
			)}
			<DateRow label="Due date" value={dueDate} onChange={onDueDateChange} />
		</div>
	);
}
