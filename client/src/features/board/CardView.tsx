import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, MessageSquare } from "lucide-react";
import "./boardCards.css";
import { memo } from "react";
import { isCardDone, isDueOverdue } from "../../shared/boardViewUtils";
import { CardEditingIndicator } from "../../shared/CardEditingIndicator";
import type { Card } from "../../types";
import type { BoardContextValue } from "./boardContextDefinition";
import { CardAssigneeChip } from "./CardAssigneeChip";
import { CardChecklistChip } from "./CardChecklistChip";
import { CardCommentPreviews } from "./CardCommentPreviews";
import { CardDetailsReveal, useCardDetailsHover } from "./CardDetailsReveal";
import { CardDueDateChip } from "./CardDueDateChip";
import { CardLabelsChip } from "./CardLabelsChip";
import { CardPhaseChip } from "./CardPhaseChip";
import { CardPriorityChip } from "./CardPriorityChip";
import { CardProjectChip } from "./CardProjectChip";
import { orderCardAttachments } from "./cardAttachmentUtils";
import { QuickCardTitle } from "./QuickCardTitle";

export type CardSaveHandler = BoardContextValue["saveCard"];

interface Props {
	card: Card;
	onOpen: (card: Card) => void;
	/** Enables in-place property editing; omit for a read-only card. */
	onSaveCard?: CardSaveHandler;
}

export function CardBody({
	onSaveTitle,
	card,
	onDueDateChange,
	onAssigneesChange,
	onPriorityChange,
	onLabelsChange,
	onProjectChange,
	onPhaseChange,
	checklistEditable = false,
	commentsInteractive = false,
}: {
	card: Card;
	onSaveTitle?: CardSaveHandler;
	onDueDateChange?: (dueDate: string | null) => Promise<unknown> | undefined;
	onAssigneesChange?: (assigneeIds: number[]) => Promise<unknown>;
	onPriorityChange?: (
		priorityId: number | null,
	) => Promise<unknown> | undefined;
	onLabelsChange?: (labelIds: number[]) => Promise<unknown>;
	onProjectChange?: (projectId: number | null) => Promise<unknown> | undefined;
	onPhaseChange?: (phaseId: number | null) => Promise<unknown> | undefined;
	/** Lets the checklist bar open a popover to check items off. */
	checklistEditable?: boolean;
	/** Lets each comment open in full and be replied to. */
	commentsInteractive?: boolean;
}) {
	const done = isCardDone(card);
	const overdue = isDueOverdue(card);
	const commentCount = card.commentCount ?? 0;
	const checklist = card.checklist ?? { done: 0, total: 0 };
	const labels = card.labels ?? [];
	const projectName = card.projectName?.trim();
	const phaseName = card.phaseName?.trim();
	const attachments = orderCardAttachments(card.attachments ?? []);
	const cover = attachments[0];
	const extraCount = attachments.length - 1;
	const labelShortcut = !card.key && !labels.length;
	return (
		<>
			<CardEditingIndicator cardId={card.id} />
			<div
				className={
					labelShortcut
						? "absolute top-2 right-2 flex"
						: "mb-1 flex items-center gap-2"
				}
			>
				<div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
					<CardLabelsChip labels={labels} onChange={onLabelsChange} />
				</div>
				{card.key && (
					<span className="shrink-0 text-[11px] leading-tight text-neutral-600 tabular-nums">
						{card.key}
					</span>
				)}
			</div>
			<div
				className={`flex items-start gap-1 ${labelShortcut ? "pr-7 pointer-coarse:pr-11" : ""}`}
			>
				<QuickCardTitle card={card} done={done} save={onSaveTitle} />
				{done && (
					<span
						className="mt-px flex size-4 shrink-0 items-center justify-center rounded-full bg-success-100 text-success-900"
						title="Done"
						aria-label="Done"
					>
						<Check size={11} strokeWidth={3} aria-hidden />
					</span>
				)}
			</div>
			{card.description.trim() && (
				<p className="board-description mt-0.5 line-clamp-2 whitespace-pre-line break-words text-sm leading-[18px] text-neutral-600">
					{card.description}
				</p>
			)}
			{cover && (
				<div className="relative mt-2 overflow-hidden rounded-sm border border-neutral-200 bg-neutral-100">
					<img
						key={cover.id}
						src={cover.thumbnailUrl}
						alt={`Attachment preview for ${card.title}`}
						title="Card attachment"
						className="board-cover h-16 w-full object-cover"
						onError={(event) => {
							const image = event.currentTarget;
							if (image.dataset.fallbackAttempted === "true") return;
							image.dataset.fallbackAttempted = "true";
							image.src = cover.originalUrl;
						}}
					/>
					{extraCount > 0 && (
						<span
							className="absolute top-1.5 right-1.5 rounded-full bg-neutral-900 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums"
							aria-label={`${extraCount} more attachments`}
						>
							+{extraCount}
						</span>
					)}
				</div>
			)}
			<div className="board-meta mt-1.5 flex flex-wrap items-center gap-1">
				{/* One slot for both looks, so the chip (and an open popover)
				    survives the first item landing: a full-width bar on its own
				    line first, or just the icon after the other chips. */}
				{(checklist.total > 0 || checklistEditable) && (
					<CardChecklistChip
						cardId={card.id}
						cardVersion={card.version}
						checklist={checklist}
						editable={checklistEditable}
					/>
				)}
				<CardPriorityChip
					priority={card.priority}
					onChange={onPriorityChange}
				/>
				<CardProjectChip
					projectId={card.projectId ?? null}
					projectName={projectName || null}
					onChange={onProjectChange}
				/>
				{(card.projectId != null || (!onProjectChange && phaseName)) && (
					<CardPhaseChip
						projectId={card.projectId ?? 0}
						phaseId={card.phaseId ?? null}
						phaseName={phaseName || null}
						onChange={card.projectId != null ? onPhaseChange : undefined}
					/>
				)}
				<CardDueDateChip
					dueDate={card.dueDate}
					overdue={overdue}
					onChange={onDueDateChange}
				/>
				{commentCount > 0 && (
					<span
						className="inline-flex items-center gap-1 text-sm text-neutral-600"
						aria-label={`${commentCount} ${commentCount === 1 ? "comment" : "comments"}`}
					>
						<MessageSquare size={11} aria-hidden />
						{commentCount}
					</span>
				)}
				<div className="ml-auto">
					<CardAssigneeChip
						assignees={card.assignees}
						onChange={onAssigneesChange}
					/>
				</div>
			</div>
			<CardCommentPreviews
				cardId={card.id}
				comments={card.recentComments}
				interactive={commentsInteractive}
			/>
		</>
	);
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
				onOpen={openDetails}
			/>
		</div>
	);
}
