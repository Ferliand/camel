import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, Check, TriangleAlert } from "lucide-react";
import { memo } from "react";
import { deadlineDaysPast } from "../features/board/boardOverviewStats";
import type { Card } from "../types";
import { formatDuration } from "../types";

interface Props {
	card: Card;
	onOpen: (card: Card) => void;
	today: string;
	done: boolean;
	density: CardDensity;
	sortable: boolean;
	inReview?: boolean;
	now?: Date;
}

export type CardDensity = "compact" | "comfortable" | "detailed";

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

/** Initials for the assignee avatar: "Jane Doe" → "JD", "cher" → "CH". */
function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "?";
	if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
	return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** "2026-06-21" → "Jun 21". Parsed from the string to avoid timezone shifts. */
function formatDue(iso: string): string {
	const [, m, d] = iso.split("-").map(Number);
	return `${MONTHS[m - 1]} ${d}`;
}

export function CardBody({
	card,
	today = null,
	done = card.doneAt !== null,
	density = "comfortable",
	inReview = false,
	now,
}: {
	card: Card;
	today?: string | null;
	done?: boolean;
	density?: CardDensity;
	inReview?: boolean;
	now?: Date;
}) {
	const daysPast = deadlineDaysPast(card.dueDate, today);
	const overdue = !done && daysPast !== null && daysPast > 0;
	const dueToday = !done && daysPast === 0;
	const DeadlineIcon = overdue ? TriangleAlert : Calendar;
	const reviewElapsed =
		card.enteredColumnAt && now
			? now.getTime() - Date.parse(card.enteredColumnAt)
			: null;
	const blockedFor =
		card.blocker && now
			? Math.max(0, now.getTime() - Date.parse(card.blocker.startedAt))
			: null;
	return (
		<>
			<p className="mb-1 font-mono text-xs text-neutral-700">#{card.id}</p>
			<div className="flex items-start gap-2">
				<p
					className={`min-w-0 flex-1 break-words text-[15px] font-semibold leading-[21px] ${density === "detailed" ? "" : "line-clamp-2"} ${
						done ? "text-neutral-500" : "text-neutral-900"
					}`}
				>
					{card.title}
				</p>
				{done && (
					<span
						className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success-100 text-success-900"
						title="Done"
						aria-label="Done"
					>
						<Check size={11} strokeWidth={3} aria-hidden />
					</span>
				)}
			</div>
			{inReview && (
				<p className="mt-1 text-sm text-neutral-700">
					{reviewElapsed !== null &&
					Number.isFinite(reviewElapsed) &&
					reviewElapsed >= 0
						? `In review for ${formatDuration(reviewElapsed)}`
						: "Review duration unavailable"}
				</p>
			)}
			{card.blocker && (
				<p className="mt-1 flex items-start gap-1 break-words rounded-md bg-error-100 px-2 py-1 text-sm text-error-900">
					<TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
					<span className="min-w-0">
						Blocked
						{blockedFor !== null && Number.isFinite(blockedFor)
							? ` for ${formatDuration(blockedFor)}`
							: ""}{" "}
						· {card.blocker.reason}
					</span>
				</p>
			)}
			{density === "detailed" && card.description.trim() && (
				<p className="mt-1 line-clamp-2 whitespace-pre-line break-words text-sm text-neutral-700">
					{card.description}
				</p>
			)}
			{((card.dueDate && !done) || card.assignees.length > 0) && (
				<div className="mt-2 flex flex-wrap items-center gap-2">
					{card.dueDate && !done && (
						<span
							className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${
								overdue
									? "bg-error-100 text-error-900"
									: "bg-neutral-100 text-neutral-600"
							}`}
							title={overdue ? "Overdue" : "Due date"}
						>
							<DeadlineIcon size={13} aria-hidden />
							{overdue
								? `Overdue ${daysPast} ${daysPast === 1 ? "day" : "days"} · `
								: ""}
							{dueToday ? "Today" : formatDue(card.dueDate)}
						</span>
					)}
					{card.assignees.length > 0 && (
						<div className="ml-auto flex -space-x-1.5">
							{card.assignees.slice(0, 3).map((assignee) => (
								<span
									key={assignee.id}
									className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white bg-primary-100 text-[10px] font-semibold text-primary-800"
									title={`Assigned to ${assignee.displayName}`}
									aria-label={`Assigned to ${assignee.displayName}`}
								>
									{initials(assignee.displayName)}
								</span>
							))}
							{card.assignees.length > 3 && (
								<span
									className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-white bg-neutral-200 px-1 text-[9px] font-semibold text-neutral-700"
									role="img"
									aria-label={card.assignees
										.slice(3)
										.map((a) => a.displayName)
										.join(", ")}
								>
									+{card.assignees.length - 3}
								</span>
							)}
						</div>
					)}
				</div>
			)}
		</>
	);
}

export default memo(CardView);

function CardView({
	card,
	onOpen,
	today,
	done,
	density,
	sortable,
	inReview,
	now,
}: Props) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({
		id: `card-${card.id}`,
		data: { type: "card", card },
		disabled: !sortable,
	});

	return (
		<div
			ref={setNodeRef}
			style={{
				transform: CSS.Transform.toString(transform),
				transition,
			}}
			{...attributes}
			{...listeners}
			data-board-card={card.id}
			onKeyDown={(event) => {
				if (event.key === "Enter" && event.target === event.currentTarget)
					onOpen(card);
			}}
			onClick={() => onOpen(card)}
			className={`group relative cursor-pointer rounded-xl border border-neutral-200 bg-white ${density === "compact" ? "p-2" : "p-3"} shadow-xs transition-[border-color,box-shadow,transform] duration-150 hover:border-neutral-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
				isDragging ? "opacity-40" : ""
			}`}
		>
			<CardBody
				card={card}
				today={today}
				done={done}
				density={density}
				inReview={inReview}
				now={now}
			/>
		</div>
	);
}
