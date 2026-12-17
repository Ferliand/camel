import { Tag } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { tagClass } from "../../shared/atomClasses";
import { labelColorClasses } from "../../shared/labelColors";
import type { TrackerVocabulary } from "../../types";
import {
	type AddCardDetailCloseReason,
	AddCardDetailPopoverShell,
} from "./AddCardDetailPopoverShell";
import { CardInlineEditFrame } from "./CardInlineEditFrame";
import { CardLabelPicker } from "./CardLabelPicker";
import { labelIdsEqual } from "./contextPanelPrimitives";
import { useQueuedSave } from "./useQueuedSave";

interface Props {
	hidden?: boolean;
	labels: TrackerVocabulary[];
	/** Omit for a read-only chip (drag overlay, previews). */
	/** Called per toggle; resolve "saved" on success (see useQueuedSave). */
	onChange?: (labelIds: number[]) => Promise<unknown>;
}

const emptyClass =
	"board-optional inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-sm px-1 text-[12px] font-normal text-neutral-600 hover:bg-neutral-100 hover:text-ink";

function LabelPills({ labels }: { labels: TrackerVocabulary[] }) {
	return labels.map((label) => (
		<span
			key={label.id}
			className={`${tagClass} max-w-full break-all text-[12px]! ${labelColorClasses(label.colour)}`}
		>
			{label.name}
		</span>
	));
}

/**
 * Label pills on a board card. With `onChange` the pills (or the
 * "Add label" chip) open a label picker in place.
 */
export function CardLabelsChip({ labels, onChange, hidden = false }: Props) {
	if (hidden && !onChange) return null;
	if (!onChange) {
		if (labels.length > 0) return <LabelPills labels={labels} />;
		return (
			<span className={emptyClass}>
				<Tag size={11} aria-hidden />
				No labels
			</span>
		);
	}
	return (
		<InteractiveLabelsChip
			hidden={hidden}
			labels={labels}
			onChange={onChange}
		/>
	);
}

function InteractiveLabelsChip({ labels, onChange, hidden }: Required<Props>) {
	const chipRef = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	const currentKey = labels
		.map((l) => l.id)
		.sort((x, y) => x - y)
		.join(",");
	// biome-ignore lint/correctness/useExhaustiveDependencies: the sorted-id key is the identity of the label set.
	const currentIds = useMemo(() => labels.map((l) => l.id), [currentKey]);
	const queue = useQueuedSave({
		current: currentIds,
		currentKey,
		equals: labelIdsEqual,
		save: onChange,
	});

	const toggle = (labelId: number) => {
		queue.update((ids) =>
			ids.includes(labelId)
				? ids.filter((id) => id !== labelId)
				: [...ids, labelId],
		);
	};

	// Every toggle is already saved (or queued), so closing only closes.
	const handleClose = (reason: AddCardDetailCloseReason) => {
		setOpen(false);
		if (reason !== "outside") {
			requestAnimationFrame(() => chipRef.current?.focus());
		}
	};

	// Keep the save queue mounted while removing the trigger and its portal.
	if (hidden) {
		if (open) setOpen(false);
		return null;
	}
	const accessibleName =
		labels.length === 0
			? "Labels: none"
			: `Labels: ${labels.map((l) => l.name).join(", ")}`;

	return (
		<CardInlineEditFrame className="inline-flex min-w-0 max-w-full">
			<button
				ref={chipRef}
				type="button"
				aria-label={accessibleName}
				title={labels.length ? undefined : "Add label"}
				aria-busy={queue.busy || undefined}
				aria-haspopup="dialog"
				aria-expanded={open}
				onClick={() => (open ? handleClose("done") : setOpen(true))}
				className="max-w-full min-w-0 cursor-pointer rounded-full text-left transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 aria-busy:opacity-80"
			>
				{labels.length > 0 ? (
					<span className="flex flex-wrap items-center gap-1">
						<LabelPills labels={labels} />
					</span>
				) : (
					<span className={emptyClass}>
						<Tag size={14} aria-hidden />
						<span className="sr-only">Add label</span>
					</span>
				)}
			</button>
			<AddCardDetailPopoverShell
				open={open}
				anchorRef={chipRef}
				title="Labels"
				fallbackHeight={380}
				ignoreAnchorPointer
				showDone={false}
				onClose={handleClose}
			>
				<CardLabelPicker
					labels={labels}
					draft={queue.selected}
					onToggle={toggle}
				/>
			</AddCardDetailPopoverShell>
		</CardInlineEditFrame>
	);
}
