import { ChevronDown, ListFilter, Rows3, Trash2 } from "lucide-react";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { BoardFilterControls } from "./BoardFilterControls";
import { densities, type PersonalBoard } from "./usePersonalBoard";

const control =
	"inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 text-sm font-medium text-neutral-800 hover:border-neutral-500 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-50 pointer-coarse:min-h-11";

export function BoardDisplayControls({
	board,
	trigger,
}: {
	board: PersonalBoard;
	trigger: RefObject<HTMLButtonElement | null>;
}) {
	const { filters, prefs, update, setFilters, storageError } = board;
	const count = Object.values(filters).filter(
		(value) => value !== null && value !== false,
	).length;
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const root = useRef<HTMLDivElement>(null);
	const panelId = useId();
	const duplicate = prefs.views.some(
		(view) => view.name.toLowerCase() === name.trim().toLowerCase(),
	);
	function close() {
		setOpen(false);
		trigger.current?.focus();
	}
	useEffect(() => {
		if (!open) return;
		const outside = (event: Event) => {
			if (!root.current?.contains(event.target as Node)) setOpen(false);
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("focusin", outside);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("focusin", outside);
		};
	}, [open]);
	return (
		<div className="flex items-center gap-2">
			<div
				className="@[42rem]:relative"
				ref={root}
				onKeyDown={(e) => {
					if (e.key === "Escape" && open) {
						e.stopPropagation();
						close();
					}
				}}
			>
				<button
					type="button"
					ref={trigger}
					aria-expanded={open}
					aria-controls={open ? panelId : undefined}
					className={`${control} aria-expanded:border-primary-300 aria-expanded:bg-primary-100`}
					onClick={() => setOpen(!open)}
				>
					<ListFilter size={15} aria-hidden />
					Filters
					{count > 0 && (
						<span className="rounded-sm bg-primary-100 px-1.5 text-primary-800 tabular-nums">
							{count}
						</span>
					)}
					<ChevronDown size={13} aria-hidden />
				</button>
				{open && (
					<div
						id={panelId}
						className="absolute top-full left-3 z-40 mt-1.5 grid max-h-[60dvh] w-96 max-w-[calc(100%-1.5rem)] grid-cols-1 gap-3 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-3 text-sm text-ink shadow-md @[42rem]:left-0 @[42rem]:max-w-none"
					>
						<BoardFilterControls filters={filters} onChange={setFilters} />
						<div className="grid min-w-0 grid-cols-1 gap-2 border-t border-neutral-200 pt-2">
							<div className="flex items-center justify-between">
								<span className="font-semibold">My views</span>
								<span className="text-[12px] text-neutral-700">
									On this device
								</span>
							</div>
							{prefs.views.map((view) => (
								<div
									key={view.name}
									className="flex min-w-0 items-center gap-1"
								>
									<button
										type="button"
										className="min-w-0 flex-1 truncate rounded-sm p-1.5 text-left hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-600"
										onClick={() => {
											board.apply(view);
											close();
										}}
									>
										{view.name}
									</button>
									<button
										type="button"
										aria-label={`Delete view ${view.name}`}
										className="rounded-sm p-2 hover:bg-error-100 focus-visible:outline-2 focus-visible:outline-primary-600"
										onClick={() => {
											if (window.confirm(`Delete view “${view.name}”?`))
												board.remove(view.name);
										}}
									>
										<Trash2 size={14} aria-hidden />
									</button>
								</div>
							))}
							<form
								className="flex gap-1.5"
								onSubmit={(e) => {
									e.preventDefault();
									if (name.trim() && !duplicate) {
										board.save(name.trim());
										setName("");
									}
								}}
							>
								<input
									aria-label="View name"
									value={name}
									onChange={(e) => setName(e.target.value)}
									maxLength={60}
									className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 focus-visible:outline-2 focus-visible:outline-primary-600"
									placeholder="Name this view"
								/>
								<button
									type="submit"
									className={control}
									disabled={!name.trim() || duplicate}
								>
									Save view
								</button>
							</form>
							{duplicate && <p role="alert">Choose a different name.</p>}
							<p className="text-[12px] text-neutral-700">
								Saves filters, card density and folded columns.
							</p>
							{storageError && (
								<p role="alert">
									Storage unavailable. Changes last for this session only.
								</p>
							)}
						</div>
					</div>
				)}
			</div>
			<label className="relative inline-flex items-center">
				<Rows3
					size={14}
					aria-hidden
					className="pointer-events-none absolute left-2 text-neutral-700"
				/>
				<select
					className={`${control} pl-7!`}
					aria-label="Card density"
					value={prefs.density}
					onChange={(e) =>
						update({ density: densities[e.currentTarget.selectedIndex] })
					}
				>
					{densities.map((value) => (
						<option key={value}>{value}</option>
					))}
				</select>
			</label>
		</div>
	);
}
