import { useRef, useState } from "react";
import type { Column } from "../../types";

export function BoardNewTask({
	columns,
	onAdd,
	controlClass,
}: {
	columns: Column[];
	onAdd: (columnId: number, title: string) => Promise<boolean>;
	controlClass: string;
}) {
	const trigger = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const close = () => {
		setOpen(false);
		trigger.current?.focus();
	};
	const canAdd = (column: Column) =>
		column.wipLimit === null || column.cards.length < column.wipLimit;

	return (
		<div className="relative max-w-full">
			<button
				ref={trigger}
				type="button"
				className={controlClass}
				aria-expanded={open}
				disabled={!columns.some(canAdd)}
				onClick={() => setOpen(!open)}
			>
				New task
			</button>
			{open && (
				<form
					className="relative z-20 mt-2 grid w-64 max-w-full gap-2 rounded-xl border border-neutral-500 bg-white p-3 text-sm shadow-md sm:absolute sm:right-0 sm:max-w-none"
					onKeyDown={(event) => {
						if (event.key === "Escape" && !saving) close();
					}}
					onSubmit={async (event) => {
						event.preventDefault();
						if (saving) return;
						const data = new FormData(event.currentTarget);
						const title = String(data.get("title")).trim();
						const column = columns.find(
							(column) => column.id === Number(data.get("column")),
						);
						if (!title || !column || !canAdd(column)) return;
						setSaving(true);
						try {
							if (await onAdd(column.id, title)) close();
						} finally {
							setSaving(false);
						}
					}}
				>
					<label className="grid gap-1">
						Task title
						<input autoFocus name="title" required className={controlClass} />
					</label>
					<label className="grid gap-1">
						Destination status
						<select
							name="column"
							required
							defaultValue=""
							className={controlClass}
						>
							<option value="">Choose status</option>
							{columns.map((column) => (
								<option
									key={column.id}
									value={column.id}
									disabled={!canAdd(column)}
								>
									{column.title}
								</option>
							))}
						</select>
					</label>
					<div className="flex gap-2">
						<button type="submit" className={controlClass} disabled={saving}>
							{saving ? "Creating…" : "Create task"}
						</button>
						<button
							type="button"
							className={controlClass}
							disabled={saving}
							onClick={close}
						>
							Cancel
						</button>
					</div>
				</form>
			)}
		</div>
	);
}
