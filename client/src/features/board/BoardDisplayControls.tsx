import { Rows3, Trash2 } from "lucide-react";
import { type RefObject, useState } from "react";
import { BoardFilterControls } from "./BoardFilterControls";
import { densities, type PersonalBoard } from "./usePersonalBoard";

const control =
	"inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-sm font-medium text-body hover:border-neutral-500 hover:bg-body/5 focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50 pointer-coarse:min-h-11";

export function BoardDisplayControls({
	board,
	trigger,
	showDensity,
}: {
	board: PersonalBoard;
	trigger: RefObject<HTMLButtonElement | null>;
	showDensity: boolean;
}) {
	const { filters, setFilters, prefs, update } = board;
	const [name, setName] = useState("");
	const { storageError } = board;
	const duplicate = prefs.views.some(
		(view) => view.name.toLowerCase() === name.trim().toLowerCase(),
	);
	return (
		<div className="flex flex-wrap items-center gap-2">
			<BoardFilterControls
				filters={filters}
				onChange={setFilters}
				triggerRef={trigger}
				renderSavedViews={(close) => (
					<div className="grid min-w-0 grid-cols-1 gap-2 border-t border-line pt-2">
						<div className="flex items-center justify-between">
							<span className="font-semibold">My views</span>
							<span className="text-[12px] text-body">On this device</span>
						</div>
						{prefs.views.map((view) => (
							<div key={view.name} className="flex min-w-0 items-center gap-1">
								<button
									type="button"
									className="min-w-0 flex-1 truncate rounded-sm p-1.5 text-left hover:bg-body/5 focus-visible:outline-2 focus-visible:outline-focus"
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
									className="rounded-sm p-2 hover:bg-error-100 focus-visible:outline-2 focus-visible:outline-focus"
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
								className="min-w-0 flex-1 rounded-md border border-line px-2 focus-visible:outline-2 focus-visible:outline-focus"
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
						<p className="text-[12px] text-body">
							Saves filters, card density and folded columns.
						</p>
						{storageError && (
							<p role="alert">
								Storage unavailable. Changes last for this session only.
							</p>
						)}
					</div>
				)}
			/>
			{showDensity && (
				<label className="relative inline-flex items-center">
					<Rows3
						size={14}
						aria-hidden
						className="pointer-events-none absolute left-2 text-body"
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
			)}
		</div>
	);
}
