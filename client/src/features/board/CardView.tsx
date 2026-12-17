import { CardBody } from "./CardBody";

export { CardBody };

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo } from "react";
import type { Card } from "../../types";
import type { BoardContextValue } from "./boardContextDefinition";
import { CardDetailsReveal, useCardDetailsHover } from "./CardDetailsReveal";

export type CardSaveHandler = BoardContextValue["saveCard"];

interface Props {
	card: Card;
	onOpen: (card: Card) => void;
	/** Enables in-place property editing; omit for a read-only card. */
	onSaveCard?: CardSaveHandler;
}

export default memo(CardView);

function CardView({ card, onOpen, onSaveCard }: Props) {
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
	});
	const openDetails = () => onOpen(card);
	const details = useCardDetailsHover(openDetails);

	return (
		<div
			ref={setNodeRef}
			style={{
				transform: CSS.Transform.toString(transform),
				transition,
			}}
			{...attributes}
			{...listeners}
			onPointerDownCapture={details.collapseOnAction}
			onKeyDownCapture={details.collapseOnAction}
			onClick={details.openOnClick}
			onPointerEnter={details.onPointerEnter}
			onPointerLeave={details.onPointerLeave}
			className={`board-task group relative pointer-coarse:[&_button]:min-h-11 pointer-coarse:[&_button]:min-w-11 cursor-grab touch-none rounded-md border border-neutral-200 bg-white px-2.5 py-2 shadow-sm hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 active:cursor-grabbing ${
				isDragging ? "opacity-40" : ""
			}`}
		>
			<CardBody
				onSaveTitle={onSaveCard}
				card={card}
				onDueDateChange={
					onSaveCard
						? (dueDate) =>
								onSaveCard(card.id, { dueDate, version: card.version })
						: undefined
				}
				onAssigneesChange={
					onSaveCard
						? (assigneeIds) =>
								onSaveCard(card.id, { assigneeIds, version: card.version })
						: undefined
				}
				onPriorityChange={
					onSaveCard
						? (priorityId) =>
								onSaveCard(card.id, { priorityId, version: card.version })
						: undefined
				}
				onLabelsChange={
					onSaveCard
						? (labelIds) =>
								onSaveCard(card.id, { labelIds, version: card.version })
						: undefined
				}
				onProjectChange={
					onSaveCard
						? (projectId) =>
								onSaveCard(card.id, {
									projectId,
									phaseId: null,
									version: card.version,
								})
						: undefined
				}
				onPhaseChange={
					onSaveCard
						? (phaseId) =>
								onSaveCard(card.id, { phaseId, version: card.version })
						: undefined
				}
				checklistEditable={Boolean(onSaveCard)}
				commentsInteractive={Boolean(onSaveCard)}
			/>
			<CardDetailsReveal
				title={card.title}
				revealed={details.revealed}
				instant={details.instant}
				onOpen={() => onOpen(card)}
			/>
		</div>
	);
}
