import { Check, LoaderCircle } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { StatusGlyph, statusGlyphSpec } from "../../shared/TrackerGlyphs";
import {
	type MyWorkStatusChoice,
	MyWorkStatusPicker,
} from "./MyWorkStatusPicker";
import { MY_WORK_GROUP_STYLE } from "./myWorkGroupStyle";
import type { MyWorkStatusGroup } from "./myWorkStatus";
import type { MyWorkDoneActionController } from "./useMyWorkDoneAction";
import type { MyWorkInProgressController } from "./useMyWorkInProgress";

/**
 * Fixed-width slot for the leading status circle. The strip under the row
 * renders an empty one too, so its text lines up with the title.
 */
export const TOGGLE_SLOT =
	"flex w-8 shrink-0 justify-center any-pointer-coarse:w-11";

// The button is the hit target (32px, 44px on coarse pointers); the visible
// circle inside it stays 20px so the row reads compact.
const TOGGLE_BUTTON =
	"group/toggle flex h-8 w-8 items-center justify-center rounded-full transition-transform any-pointer-coarse:h-11 any-pointer-coarse:w-11 motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary-600 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60";

/** Tracker's done glyph (filled, white check); the check draws in once when `celebrating`. */
function DoneMark({ celebrating }: { celebrating: boolean }) {
	return (
		<span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-600 text-white">
			<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
				<path
					data-testid="my-work-done-check"
					d="M5 12.5 10 17.5 19 7"
					stroke="currentColor"
					strokeWidth="3"
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeDasharray="24"
					className={
						celebrating
							? "animate-check-draw motion-reduce:animate-check-fade"
							: undefined
					}
				/>
			</svg>
		</span>
	);
}

const PROGRESS_SPEC = { shape: "progress", fraction: 0.5 } as const;
const DONE_SPEC = { shape: "done", fraction: 1 } as const;

/** What the circle shows: Tracker's glyph for In Progress, else the open circle. */
function CircleFace({
	group,
	inFlight,
}: {
	group: MyWorkStatusGroup;
	inFlight: boolean;
}) {
	if (inFlight) {
		return (
			<span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-current bg-white">
				<LoaderCircle
					size={12}
					className="animate-spin motion-reduce:animate-none"
					aria-hidden
				/>
			</span>
		);
	}
	if (group === "started") {
		return (
			<span
				data-testid="my-work-status-glyph-progress"
				className="flex h-5 w-5 items-center justify-center"
			>
				<StatusGlyph spec={PROGRESS_SPEC} size={20} />
			</span>
		);
	}
	return (
		<span
			data-testid="my-work-done-circle"
			className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-current bg-white transition-colors group-hover/toggle:bg-neutral-50 motion-reduce:transition-none"
		>
			<Check
				size={11}
				strokeWidth={3}
				className="opacity-0 transition-opacity group-hover/toggle:opacity-40 motion-reduce:transition-none"
				aria-hidden
			/>
		</span>
	);
}

function statusChoices({
	controller,
	inProgress,
	group,
	close,
}: {
	controller: MyWorkDoneActionController;
	inProgress: MyWorkInProgressController;
	group: MyWorkStatusGroup;
	close: (refocus: boolean) => void;
}): MyWorkStatusChoice[] {
	const isStarted = group === "started";
	const progressSpec =
		inProgress.statuses && inProgress.statusId !== null
			? statusGlyphSpec(inProgress.statuses, inProgress.statusId)
			: PROGRESS_SPEC;
	return [
		{
			id: "in-progress",
			label: "In Progress",
			icon: <StatusGlyph spec={progressSpec} />,
			checked: isStarted,
			disabled: !isStarted && inProgress.statusId === null,
			onChoose: () => {
				close(true);
				if (!isStarted) void inProgress.choose();
			},
		},
		{
			id: "done",
			label: "Done",
			icon: <StatusGlyph spec={DONE_SPEC} />,
			checked: false,
			disabled: controller.disabledReason !== null,
			title: controller.disabledReason ?? undefined,
			onChoose: () => {
				close(true);
				inProgress.clearMessage();
				controller.handleClick();
			},
		},
	];
}

/**
 * Leading status circle. It opens a picker for In Progress or Done; Done runs
 * the shared Mark done action. Done (locally or per the shared snapshot) shows
 * the filled check; items already terminal on load show a static mark.
 */
export function MyWorkDoneToggle({
	controller,
	inProgress,
	group,
	celebrating = false,
}: {
	controller: MyWorkDoneActionController;
	inProgress: MyWorkInProgressController;
	group: MyWorkStatusGroup;
	celebrating?: boolean;
}) {
	const [open, setOpen] = useState(false);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const restoreFocus = useRef(false);
	useLayoutEffect(() => {
		if (open || !restoreFocus.current) return;
		restoreFocus.current = false;
		triggerRef.current?.focus();
	}, [open]);
	const close = useCallback((refocus: boolean) => {
		restoreFocus.current = refocus;
		setOpen(false);
	}, []);
	const style = MY_WORK_GROUP_STYLE[group];
	if (controller.completed) {
		return (
			<span className={TOGGLE_SLOT}>
				<DoneMark celebrating={celebrating} />
			</span>
		);
	}
	if (controller.hideButton) {
		const Icon = style.icon;
		return (
			<span className={TOGGLE_SLOT} data-testid="my-work-status-static">
				{group === "completed" ? (
					<StatusGlyph spec={DONE_SPEC} size={20} />
				) : (
					<Icon size={20} className={style.iconTone} aria-hidden />
				)}
			</span>
		);
	}
	const { identity, reasonId } = controller;
	const inFlight = controller.inFlight || inProgress.inFlight;
	const openPicker = () => {
		setOpen(true);
		inProgress.load();
	};
	return (
		<span className={TOGGLE_SLOT}>
			<button
				ref={triggerRef}
				type="button"
				onClick={() => (open ? close(false) : openPicker())}
				onKeyDown={(event) => {
					if (event.key !== "ArrowDown" || open) return;
					event.preventDefault();
					openPicker();
				}}
				disabled={inFlight}
				aria-label="Change status"
				aria-haspopup="menu"
				aria-expanded={open}
				aria-describedby={reasonId}
				aria-busy={inFlight || undefined}
				data-testid={`my-work-done-action-${identity.replace(/[^a-zA-Z0-9_-]+/g, "-")}`}
				className={`${TOGGLE_BUTTON} ${style.iconTone}`}
			>
				<CircleFace group={group} inFlight={inFlight} />
			</button>
			{open && (
				<MyWorkStatusPicker
					anchorRef={triggerRef}
					choices={statusChoices({ controller, inProgress, group, close })}
					onClose={close}
				/>
			)}
		</span>
	);
}
