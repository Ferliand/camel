import { useRef, useState } from "react";
import { ApiError, api } from "../api";
import { useBoard } from "../context/BoardContext";
import type { Card } from "../types";

export default function CardMoveControl({ card }: { card: Card }) {
	const {
		activeWorkspaceId,
		columns,
		cancelScheduledRefresh,
		refresh,
		showToast,
	} = useBoard();
	const [destination, setDestination] = useState("");
	const [moving, setMoving] = useState(false);
	const pending = useRef(false);
	const targets = (columns ?? []).filter(
		(column) => column.id !== card.columnId,
	);
	const target = targets.find((column) => String(column.id) === destination);
	if (activeWorkspaceId === null || targets.length === 0) return null;

	async function move() {
		if (activeWorkspaceId === null || !target || pending.current) return;
		pending.current = true;
		setMoving(true);
		try {
			cancelScheduledRefresh();
			await api.moveCard(activeWorkspaceId, card.id, {
				toColumnId: target.id,
				index: target.cards.length,
				version: card.version,
			});
			setDestination("");
			await refresh();
		} catch (error) {
			if (error instanceof ApiError && error.code === "version_conflict") {
				showToast(
					"The task changed while you were viewing it. Try again.",
					"warning",
				);
				await refresh();
			} else if (error instanceof ApiError && error.status === 409) {
				showToast("WIP limit reached.", "warning");
			} else {
				showToast("Couldn't move the task. Try again.", "error");
			}
		} finally {
			setMoving(false);
			pending.current = false;
		}
	}

	return (
		<form
			className="flex flex-wrap items-end gap-2 border-b border-neutral-200 p-4"
			onSubmit={(event) => {
				event.preventDefault();
				void move();
			}}
		>
			<label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-neutral-800">
				Move to
				<select
					className="min-h-9 rounded-md border border-neutral-500 bg-white px-2 focus-visible:outline-2 focus-visible:outline-primary-600"
					disabled={moving}
					value={destination}
					onChange={(event) => setDestination(event.target.value)}
				>
					<option value="">Choose status</option>
					{targets.map((column) => {
						const full =
							column.wipLimit !== null &&
							column.cards.length >= column.wipLimit;
						return (
							<option key={column.id} value={column.id} disabled={full}>
								{column.title}
								{full ? " · WIP limit reached" : ""}
							</option>
						);
					})}
				</select>
			</label>
			<button
				type="submit"
				disabled={!target || moving}
				className="min-h-9 rounded-md bg-primary-700 px-3 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:bg-neutral-200 disabled:text-neutral-700"
			>
				{moving ? "Moving…" : "Move task"}
			</button>
		</form>
	);
}
