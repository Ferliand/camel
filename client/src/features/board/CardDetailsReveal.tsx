import { useDndContext } from "@dnd-kit/core";
import { PanelRightOpen } from "lucide-react";
import {
	type MouseEvent,
	type PointerEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { CardInlineEditFrame } from "./CardInlineEditFrame";

/** Grace before collapsing, so brushing the card edge doesn't flicker. */
export const CARD_DETAILS_LEAVE_MS = 150;
/** Length of the row's slide; keep in sync with `duration-200` below. */
export const CARD_DETAILS_SLIDE_MS = 200;
/**
 * Movement that snaps a sliding-closed row shut, well under the board's
 * 5px drag activation, so dnd-kit measures the card at its final height.
 */
const PRESS_SNAP_PX = 2;

/**
 * Reveal state for a board card's "Open details" row. Hovering never opens
 * it: only a click on the card's own content slides it out (#279), and
 * never while any card is being dragged. A press on an open row slides it
 * closed, and a click on the content while it is open keeps it closed (a
 * toggle). If that press starts to move, the slide snaps shut before the
 * drag activates, so the drag measures the card at its normal height; a key
 * press collapses it at once. Once open, it collapses shortly after the
 * pointer leaves the card; coming back within that grace keeps it open.
 */
export function useCardDetailsHover() {
	const { active } = useDndContext();
	const dragging = active !== null;
	const [revealed, setRevealed] = useState(false);
	const [instant, setInstant] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	/** Whether the row was open when the current press began. */
	const openAtPressRef = useRef(false);
	/** Where a press on an open row began, while its slide may still run. */
	const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
	/** Last pointer position seen inside the card. */
	const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

	const clearTimer = useCallback(() => {
		if (timerRef.current !== null) clearTimeout(timerRef.current);
		timerRef.current = null;
	}, []);

	useEffect(() => clearTimer, [clearTimer]);

	useEffect(() => {
		if (!dragging) return;
		openAtPressRef.current = false;
		pressOriginRef.current = null;
		clearTimer();
		setInstant(true);
		setRevealed(false);
	}, [dragging, clearTimer]);

	/** Re-entering the card cancels a pending collapse; it never reveals. */
	const onPointerEnter = () => {
		clearTimer();
	};

	/**
	 * A leave at the last known pointer position means the content scrolled
	 * out from under a still pointer (say, the row scrolling into view), not
	 * that the pointer moved away, so the row stays open.
	 */
	const onPointerLeave = (event: PointerEvent) => {
		const last = lastPointerRef.current;
		lastPointerRef.current = null;
		if (last && last.x === event.clientX && last.y === event.clientY) return;
		openAtPressRef.current = false;
		pressOriginRef.current = null;
		clearTimer();
		setInstant(false);
		timerRef.current = setTimeout(() => {
			timerRef.current = null;
			setRevealed(false);
		}, CARD_DETAILS_LEAVE_MS);
	};

	const collapseNow = () => {
		clearTimer();
		setInstant(true);
		setRevealed(false);
	};

	/**
	 * Any press or key inside the card (a chip, the body, a keyboard drag)
	 * hides the row at once; the row's own button is left alone so its click
	 * still lands. Use in the capture phase: chip frames stop bubbling.
	 */
	const collapseOnAction = (event: {
		target: EventTarget | null;
		type: string;
		button?: number;
		clientX?: number;
		clientY?: number;
	}) => {
		const target = event.target as Element | null;
		pressOriginRef.current = null;
		if (event.type === "pointerdown") {
			lastPointerRef.current = { x: event.clientX ?? 0, y: event.clientY ?? 0 };
		}
		if (target?.closest?.("[data-card-details-reveal]")) {
			openAtPressRef.current = false;
			return;
		}
		// Only a primary press can end in a click that toggles the row.
		const press = event.type === "pointerdown" && (event.button ?? 0) === 0;
		openAtPressRef.current = press && revealed;
		if (press && revealed) {
			pressOriginRef.current = { x: event.clientX ?? 0, y: event.clientY ?? 0 };
			clearTimer();
			setInstant(false);
			setRevealed(false);
			return;
		}
		collapseNow();
	};

	/**
	 * Tracks the pointer, and snaps a sliding-closed row shut once a press on
	 * it starts to move. dnd-kit's own move listener runs first, but it only
	 * schedules a render; flushSync commits the snap before that render
	 * measures the card.
	 */
	const onPointerMove = (event: PointerEvent) => {
		lastPointerRef.current = { x: event.clientX, y: event.clientY };
		const origin = pressOriginRef.current;
		if (!origin) return;
		if (event.buttons === 0) {
			pressOriginRef.current = null;
			return;
		}
		const moved = Math.max(
			Math.abs(event.clientX - origin.x),
			Math.abs(event.clientY - origin.y),
		);
		if (moved < PRESS_SNAP_PX) return;
		pressOriginRef.current = null;
		flushSync(() => setInstant(true));
	};

	/**
	 * A click on the card's own content (title, padding, comment text) slides
	 * the row out at once. Controls keep their own click. A click after a
	 * drop never gets here: dnd-kit swallows it.
	 */
	const revealOnClick = (event: MouseEvent) => {
		const card = event.currentTarget;
		const target = event.target as Element;
		if (dragging || !card.contains(target)) return;
		const hit = target.closest(CARD_CONTROLS);
		if (hit && hit !== card && card.contains(hit)) return;
		pressOriginRef.current = null;
		if (openAtPressRef.current) {
			// The press already hid the open row; keep it hidden.
			openAtPressRef.current = false;
			return;
		}
		clearTimer();
		setInstant(false);
		setRevealed(true);
	};

	return {
		revealed,
		instant,
		onPointerEnter,
		onPointerLeave,
		collapseNow,
		collapseOnAction,
		onPointerMove,
		revealOnClick,
	};
}

/** Things on a card that handle a click themselves. */
const CARD_CONTROLS =
	'button, a, input, textarea, [role="button"], [data-card-details-reveal]';

function prefersReducedMotion(): boolean {
	return (
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

/**
 * Once the row has slid out, scroll it into view so a card at the bottom of
 * a column never hides its button below the fold. "nearest" leaves a row
 * that is already visible alone.
 */
function useScrollIntoViewWhenRevealed(revealed: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!revealed) return;
		const reduced = prefersReducedMotion();
		const timer = setTimeout(
			() => {
				ref.current?.scrollIntoView?.({
					block: "nearest",
					inline: "nearest",
					behavior: reduced ? "auto" : "smooth",
				});
			},
			reduced ? 0 : CARD_DETAILS_SLIDE_MS,
		);
		return () => clearTimeout(timer);
	}, [revealed]);
	return ref;
}

/**
 * The card's bottom row: a divider and an "Open details" button that slides
 * out of the card when the card is clicked, then scrolls into view. It stays
 * in the tab order while collapsed and opens when the button has keyboard
 * focus; on devices without hover it stays open.
 */
export function CardDetailsReveal({
	title,
	revealed,
	instant,
	onOpen,
}: {
	title: string;
	revealed: boolean;
	instant: boolean;
	onOpen: () => void;
}) {
	const ref = useScrollIntoViewWhenRevealed(revealed);
	// scroll-mb-5 (20px) = the card's py-2.5 (CardView) plus the column's
	// pb-2.5 (ColumnView), so scrolling the row in shows the whole card.
	return (
		<div
			ref={ref}
			data-testid="card-details-reveal"
			data-card-details-reveal=""
			data-revealed={revealed || undefined}
			className={`-mr-3 -ml-3.5 grid scroll-mb-5 has-[:focus-visible]:grid-rows-[1fr] [@media(hover:none)]:grid-rows-[1fr] ${
				revealed ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
			} ${
				instant
					? "transition-none"
					: "transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
			}`}
		>
			<div className="min-h-0 overflow-hidden">
				<CardInlineEditFrame className="mt-2 flex border-neutral-200 border-t px-1.5 pt-1">
					<button
						type="button"
						aria-label={`Open details for ${title}`}
						onClick={onOpen}
						className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-neutral-600 text-sm transition-colors hover:bg-neutral-100 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600 any-pointer-coarse:min-h-11"
					>
						<PanelRightOpen size={14} aria-hidden />
						Open details
					</button>
				</CardInlineEditFrame>
			</div>
		</div>
	);
}
