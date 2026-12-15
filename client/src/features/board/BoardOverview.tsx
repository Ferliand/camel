import { TriangleAlert } from "lucide-react";
import type { BoardStage, summarizeBoard } from "./boardOverviewStats";

export type OverviewSelection = BoardStage | "overdue";

export function BoardOverview({
	summary,
	filtered,
	active,
	onSelect,
}: {
	summary: ReturnType<typeof summarizeBoard>;
	filtered: boolean;
	active: OverviewSelection | null;
	onSelect: (selection: OverviewSelection) => void;
}) {
	const { total, done, percentDone, inProgress, inReview, overdue } = summary;
	const controls = [
		{ id: "done", label: `${done}/${total} done (${percentDone}%)` },
		{ id: "inProgress", label: `${inProgress} in progress` },
		{ id: "inReview", label: `${inReview} in review` },
		{ id: "overdue", label: `${overdue} overdue` },
	] as const;

	return (
		<div
			role="group"
			aria-label="Board statistics"
			className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-700"
		>
			{filtered && <span className="font-semibold">Filtered results</span>}
			{total === 0 && <span>0 tasks</span>}
			{controls.map(({ id, label }) => {
				if (total === 0 && active !== id) return null;
				const tone =
					id === "overdue" && overdue > 0
						? "border-error-500 bg-error-100 text-error-900"
						: "border-neutral-500 bg-white text-neutral-800";
				return (
					<button
						key={id}
						type="button"
						aria-pressed={active === id}
						onClick={() => onSelect(id)}
						className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2 font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 aria-pressed:underline ${tone}`}
					>
						{id === "overdue" && overdue > 0 && (
							<TriangleAlert size={14} aria-hidden />
						)}
						{total === 0 ? "Clear selection" : label}
					</button>
				);
			})}
		</div>
	);
}
