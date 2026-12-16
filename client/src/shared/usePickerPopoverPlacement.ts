import { type RefObject, useLayoutEffect, useState } from "react";
import { computePopoverPosition, POPOVER_WIDTH } from "./popoverPlacement";

const VIEWPORT_PADDING = 8;
const PANEL_GAP = 6;

/** Positions the portaled ("inline") picker panel next to its trigger. */
export function useInlinePickerPlacement({
	open,
	enabled,
	align,
	triggerRef,
	popoverRef,
}: {
	open: boolean;
	enabled: boolean;
	align: "left" | "right";
	triggerRef: RefObject<HTMLButtonElement | null>;
	popoverRef: RefObject<HTMLDivElement | null>;
}) {
	const [popoverCoords, setPopoverCoords] = useState<{
		top: number;
		left: number;
	} | null>(null);
	const [popoverPositioned, setPopoverPositioned] = useState(false);

	useLayoutEffect(() => {
		if (!open || !enabled) {
			setPopoverCoords(null);
			setPopoverPositioned(false);
			return;
		}

		const updatePosition = () => {
			const trigger = triggerRef.current;
			const popover = popoverRef.current;
			if (!trigger) return;
			const triggerRect = trigger.getBoundingClientRect();
			const popoverHeight = popover?.offsetHeight ?? 280;
			const popoverWidth = popover?.offsetWidth ?? POPOVER_WIDTH;
			const position = computePopoverPosition({
				trigger: triggerRect,
				popoverWidth,
				popoverHeight,
				align,
				viewportWidth: window.innerWidth,
				viewportHeight: window.innerHeight,
			});
			setPopoverCoords({ top: position.top, left: position.left });
			setPopoverPositioned(true);
		};

		updatePosition();
		const raf = requestAnimationFrame(updatePosition);
		window.addEventListener("resize", updatePosition);
		document.addEventListener("scroll", updatePosition, true);
		const popover = popoverRef.current;
		const resizeObserver =
			typeof ResizeObserver !== "undefined"
				? new ResizeObserver(updatePosition)
				: null;
		if (popover && resizeObserver) resizeObserver.observe(popover);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("resize", updatePosition);
			document.removeEventListener("scroll", updatePosition, true);
			resizeObserver?.disconnect();
		};
	}, [open, enabled, align, triggerRef, popoverRef]);

	return { popoverCoords, popoverPositioned };
}

/**
 * For a non-portaled chip panel that opens below its trigger: the height left
 * between the trigger and the bottom of its scroll container (or viewport), so
 * the list scrolls instead of running off-screen. The panel never flips above,
 * because an ancestor with overflow (such as `<main>`) would clip it there.
 */
export function useChipPanelMaxHeight({
	open,
	enabled,
	triggerRef,
}: {
	open: boolean;
	enabled: boolean;
	triggerRef: RefObject<HTMLButtonElement | null>;
}) {
	const [maxHeight, setMaxHeight] = useState<number | null>(null);

	useLayoutEffect(() => {
		if (!open || !enabled) {
			setMaxHeight(null);
			return;
		}
		const update = () => {
			const trigger = triggerRef.current;
			if (!trigger) return;
			const triggerBottom = trigger.getBoundingClientRect().bottom;
			const container = trigger.closest("main")?.getBoundingClientRect();
			const limit =
				container && container.bottom > 0
					? Math.min(container.bottom, window.innerHeight)
					: window.innerHeight;
			setMaxHeight(
				Math.max(0, limit - triggerBottom - VIEWPORT_PADDING - PANEL_GAP),
			);
		};
		update();
		window.addEventListener("resize", update);
		document.addEventListener("scroll", update, true);
		return () => {
			window.removeEventListener("resize", update);
			document.removeEventListener("scroll", update, true);
		};
	}, [open, enabled, triggerRef]);

	return maxHeight;
}
