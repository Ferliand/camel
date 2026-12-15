import { CardBody, type CardDensity } from "../../components/CardView";
import type { Card, Column } from "../../types";
import { boardStage } from "./boardOverviewStats";

export type BoardView = "Board" | "List" | "Timeline";

const timelineDate = new Intl.DateTimeFormat("en", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

export function BoardTaskList({
	columns,
	onOpen,
	timeline,
	today,
	now,
	density,
}: {
	columns: Column[];
	onOpen: (card: Card) => void;
	timeline: boolean;
	today: string;
	now: Date;
	density: CardDensity;
}) {
	const groups = new Map<string, { card: Card; column: Column }[]>();
	for (const column of columns) {
		for (const card of column.cards) {
			const key = timeline ? (card.dueDate ?? "") : String(column.id);
			const entry = { card, column };
			const group = groups.get(key);
			if (group) group.push(entry);
			else groups.set(key, [entry]);
		}
	}
	const sections = [...groups];
	if (timeline) {
		sections.sort(([a], [b]) => {
			if (!a) return 1;
			if (!b) return -1;
			return a.localeCompare(b);
		});
	}
	return (
		<div className="mx-auto max-w-4xl space-y-4">
			{sections.map(([key, cards]) => (
				<section key={key}>
					<h2 className="mb-2 text-base font-semibold text-neutral-900">
						{timeline
							? key
								? timelineDate.format(new Date(key))
								: "No deadline"
							: cards[0].column.title}
					</h2>
					<ul className="space-y-2">
						{cards.map(({ card, column }) => (
							<li key={card.id}>
								<button
									type="button"
									data-board-card={card.id}
									aria-label={card.title}
									onClick={() => onOpen(card)}
									className="block w-full rounded-xl border border-neutral-200 bg-white p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
								>
									<CardBody
										card={card}
										today={today}
										done={column.isDone}
										density={density}
										inReview={boardStage(column) === "inReview"}
										now={now}
									/>
									{timeline && (
										<span className="text-sm text-neutral-700">
											{column.title}
										</span>
									)}
								</button>
							</li>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}
