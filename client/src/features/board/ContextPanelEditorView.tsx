import { MessageSquare, Paperclip, X } from "lucide-react";
import {
	type Dispatch,
	type ReactNode,
	type SetStateAction,
	useId,
	useRef,
} from "react";
import type { CardAttachmentUploadResponse } from "../../api";
import type { PreparedImagePair } from "../../shared/imageAttachments";
import { TicketIntakeChatOverlay } from "../../shared/TicketIntakeChatOverlay";
import { useTicketIntakeChat } from "../../shared/useTicketIntakeChat";
import type { Card, WorkspaceMember } from "../../types";
import { AssigneePicker } from "./AssigneePicker";
import BoardCardTaxonomyFields from "./BoardCardTaxonomyFields";
import CardAttachments from "./CardAttachments";
import type { FocusEntryButtonRenderer } from "./contextPanelPrimitives";
import { inputClass } from "./contextPanelPrimitives";

export interface ContextPanelEditorViewProps {
	activeWorkspaceId: number | null;
	assigneeIds: number[];
	assigneeOptions: WorkspaceMember[];
	card: Card;
	children?: ReactNode;
	columnTitle: string | null;
	comments: ReactNode;
	headerActions: ReactNode;
	deleteAttachment: (attachmentId: number) => Promise<void>;
	description: string;
	dueDate: string | null;
	startDate: string | null;
	labelIds: number[];
	onClose: () => void;
	onEditingStart?: () => void;
	onEditingInput?: () => void;
	onEditingEnd?: () => void;
	openTicketIntake: ReturnType<typeof useTicketIntakeChat>["open"];
	phaseId: number | null;
	priorityId: number | null;
	projectId: number | null;
	renderFocusEntryButton: FocusEntryButtonRenderer;
	save: () => Promise<void>;
	setAssigneeIds: Dispatch<SetStateAction<number[]>>;
	setDescription: Dispatch<SetStateAction<string>>;
	setDueDate: Dispatch<SetStateAction<string | null>>;
	setStartDate: Dispatch<SetStateAction<string | null>>;
	setLabelIds: Dispatch<SetStateAction<number[]>>;
	setPhaseId: Dispatch<SetStateAction<number | null>>;
	setPriorityId: Dispatch<SetStateAction<number | null>>;
	setProjectId: Dispatch<SetStateAction<number | null>>;
	showTaskActions: boolean;
	ticketIntakeChat: ReturnType<typeof useTicketIntakeChat>;
	ticketIntakeEnabled: boolean;
	title: string;
	setTitle: Dispatch<SetStateAction<string>>;
	uploadAttachments: (
		pairs: PreparedImagePair[],
	) => Promise<CardAttachmentUploadResponse>;
}

export function ContextPanelEditorView({
	activeWorkspaceId,
	assigneeIds,
	assigneeOptions,
	card,
	children,
	columnTitle,
	comments,
	headerActions,
	deleteAttachment,
	description,
	dueDate,
	startDate,
	labelIds,
	onClose,
	onEditingStart,
	onEditingInput,
	onEditingEnd,
	openTicketIntake,
	phaseId,
	priorityId,
	projectId,
	renderFocusEntryButton,
	save,
	setAssigneeIds,
	setDescription,
	setDueDate,
	setStartDate,
	setLabelIds,
	setPhaseId,
	setPriorityId,
	setProjectId,
	showTaskActions,
	ticketIntakeChat,
	ticketIntakeEnabled,
	title,
	setTitle,
	uploadAttachments,
}: ContextPanelEditorViewProps) {
	const commentsId = useId();
	const attachmentsId = useId();
	const commentsTarget = useRef<HTMLDivElement>(null);
	const attachmentsTarget = useRef<HTMLDivElement>(null);
	const shortcutClass =
		"inline-flex min-h-9 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-600 pointer-coarse:min-h-11";
	const showAttachments = activeWorkspaceId !== null;
	const assigneesField = (
		<div className="min-w-0">
			<span className="text-sm font-medium text-neutral-700">Assignees</span>
			<AssigneePicker
				members={assigneeOptions}
				value={assigneeIds}
				onChange={setAssigneeIds}
			/>
		</div>
	);

	function jumpTo(section: HTMLDivElement | null) {
		section?.focus({ preventScroll: true });
		section?.scrollIntoView?.({ block: "start" });
	}

	return (
		<>
			<header className="shrink-0 border-b border-neutral-200 px-4 pt-2 pb-2 md:px-5">
				<div className="flex items-center gap-2">
					<div className="flex min-w-0 flex-1 items-center gap-2 text-sm text-neutral-700">
						{card.key && (
							<span className="shrink-0 tabular-nums">{card.key}</span>
						)}
						<span className="truncate rounded-sm bg-neutral-100 px-1.5 py-0.5">
							{columnTitle ?? "Card details"}
						</span>
					</div>
					{headerActions}
					<button
						type="button"
						onClick={onClose}
						aria-label="Close panel"
						className="grid size-8 shrink-0 place-items-center rounded-sm text-neutral-700 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-600 pointer-coarse:size-11"
					>
						<X size={18} aria-hidden />
					</button>
				</div>
				<label className="mt-1 block">
					<span className="sr-only">Title</span>
					<textarea
						className="field-sizing-content block max-h-28 w-full resize-none rounded-sm border border-transparent px-1 py-1 text-[19px] font-semibold leading-snug text-ink hover:border-neutral-200 focus-visible:outline-2 focus-visible:outline-primary-600"
						rows={1}
						value={title}
						onFocus={onEditingStart}
						onInput={onEditingInput}
						onBlur={onEditingEnd}
						onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, " "))}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.nativeEvent.isComposing)
								e.preventDefault();
						}}
						placeholder="Card title"
					/>
				</label>
				<div className="mt-1 flex flex-wrap items-center gap-x-1">
					{comments && (
						<button
							type="button"
							aria-controls={commentsId}
							onClick={() => jumpTo(commentsTarget.current)}
							className={shortcutClass}
						>
							<MessageSquare size={15} aria-hidden />
							Comments
							{card.commentCount !== undefined && ` (${card.commentCount})`}
						</button>
					)}
					{showAttachments && (
						<button
							type="button"
							aria-controls={attachmentsId}
							onClick={() => jumpTo(attachmentsTarget.current)}
							className={shortcutClass}
						>
							<Paperclip size={15} aria-hidden />
							Attachments ({card.attachments?.length ?? 0})
						</button>
					)}
				</div>
			</header>
			{showTaskActions && (
				<div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-neutral-200 px-4 py-2">
					{renderFocusEntryButton({
						source: "board",
						taskId: card.id,
						taskKey: card.key ?? null,
					})}
					{activeWorkspaceId !== null && ticketIntakeEnabled && (
						<button
							type="button"
							onClick={() =>
								openTicketIntake({
									variant: "card",
									prefill: {
										title: card.title,
										description: card.description,
										cardId: card.id,
										cardLink: `/board/card/${card.id}`,
									},
								})
							}
							className="rounded-full px-2.5 py-1.5 text-sm font-medium text-primary-600 hover:bg-primary-100 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
						>
							Report issue
						</button>
					)}
				</div>
			)}

			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				<section
					onFocusCapture={onEditingStart}
					onInputCapture={onEditingInput}
					onBlurCapture={onEditingEnd}
					aria-label="Details"
					className="space-y-3 px-4 py-4"
				>
					<label className="block">
						<span className="text-sm font-medium text-neutral-700">
							Description
						</span>
						<textarea
							className={inputClass}
							value={description}
							onChange={(e) => setDescription(e.target.value)}
							rows={3}
							placeholder="Add details..."
						/>
					</label>
					{activeWorkspaceId !== null ? (
						<BoardCardTaxonomyFields
							workspaceId={activeWorkspaceId}
							priorityId={priorityId}
							labelIds={labelIds}
							projectId={projectId}
							phaseId={phaseId}
							projectName={card.projectName}
							phaseName={card.phaseName}
							priority={card.priority}
							labels={card.labels}
							dueDate={dueDate}
							onDueDateChange={setDueDate}
							startDate={startDate}
							onStartDateChange={setStartDate}
							onPriorityChange={setPriorityId}
							onLabelIdsChange={setLabelIds}
							onProjectChange={(nextProjectId, nextPhaseId) => {
								setProjectId(nextProjectId);
								setPhaseId(nextPhaseId);
							}}
							onPhaseChange={setPhaseId}
						>
							{assigneesField}
						</BoardCardTaxonomyFields>
					) : (
						assigneesField
					)}
				</section>
				{showAttachments && (
					<div
						id={attachmentsId}
						ref={attachmentsTarget}
						tabIndex={-1}
						className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600"
					>
						<CardAttachments
							card={card}
							workspaceId={activeWorkspaceId}
							onUpload={uploadAttachments}
							onDelete={deleteAttachment}
						/>
					</div>
				)}
				{comments && (
					<div
						id={commentsId}
						ref={commentsTarget}
						tabIndex={-1}
						className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600"
					>
						{comments}
					</div>
				)}
				{children}
			</div>

			{ticketIntakeEnabled && (
				<TicketIntakeChatOverlay
					chat={ticketIntakeChat}
					onClose={ticketIntakeChat.close}
					ariaLabel="Report issue from card"
				/>
			)}

			<div className="flex shrink-0 items-center justify-end gap-2 border-t border-neutral-200 bg-white px-4 py-3">
				<button
					onClick={onClose}
					className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1.5 text-sm font-medium text-primary-700 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
				>
					Cancel
				</button>
				<button
					onClick={() => void save()}
					className="bg-ink px-3 py-1.5 text-sm text-white rounded-full font-semibold shadow-sm transition-[background-color,box-shadow,translate] hover:bg-neutral-900 hover:shadow-md hover:-translate-y-px motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
				>
					Save changes
				</button>
			</div>
		</>
	);
}
