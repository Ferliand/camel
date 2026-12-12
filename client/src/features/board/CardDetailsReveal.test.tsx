import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	CARD_DETAILS_HOVER_MS,
	CARD_DETAILS_LEAVE_MS,
	CardDetailsReveal,
	useCardDetailsHover,
} from "./CardDetailsReveal";

const dnd = vi.hoisted(() => ({ active: null as unknown }));

vi.mock("@dnd-kit/core", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@dnd-kit/core")>();
	return { ...actual, useDndContext: () => ({ active: dnd.active }) };
});

function Harness({
	onOpen = vi.fn(),
	busy = false,
}: {
	onOpen?: () => void;
	busy?: boolean;
}) {
	const details = useCardDetailsHover();
	return (
		// role="button" + tabIndex like the real sortable card (dnd-kit attributes).
		<div
			data-testid="card"
			role="button"
			tabIndex={0}
			onClick={details.revealOnClick}
			onPointerEnter={details.onPointerEnter}
			onPointerLeave={details.onPointerLeave}
			onPointerDownCapture={details.collapseOnAction}
			onKeyDownCapture={details.collapseOnAction}
		>
			<span onPointerDown={(event) => event.stopPropagation()}>
				<button type="button" aria-expanded={busy}>
					Chip
				</button>
			</span>
			<input aria-label="Add an item" />
			<p>Body text</p>
			<button type="button">Plain</button>
			{createPortal(<p>Popover text</p>, document.body)}
			<CardDetailsReveal
				title="Ship it"
				revealed={details.revealed}
				instant={details.instant}
				onOpen={onOpen}
			/>
		</div>
	);
}

const reveal = () => screen.getByTestId("card-details-reveal");
const isRevealed = () => reveal().dataset.revealed === "true";
const enter = (pointerType = "mouse") =>
	fireEvent.pointerEnter(screen.getByTestId("card"), { pointerType });
const advance = (ms: number) =>
	act(() => {
		vi.advanceTimersByTime(ms);
	});

describe("CardDetailsReveal", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		dnd.active = null;
	});
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	it("slides out only after the pointer rests for 1s", () => {
		render(<Harness />);
		enter();
		advance(CARD_DETAILS_HOVER_MS - 1);
		expect(isRevealed()).toBe(false);
		advance(1);
		expect(isRevealed()).toBe(true);
		expect(reveal().className).toContain("grid-rows-[1fr]");
	});

	it("cancels when the pointer leaves early", () => {
		render(<Harness />);
		enter();
		advance(800);
		fireEvent.pointerLeave(screen.getByTestId("card"));
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(false);
	});

	it("collapses shortly after the pointer leaves", () => {
		render(<Harness />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		fireEvent.pointerLeave(screen.getByTestId("card"));
		advance(CARD_DETAILS_LEAVE_MS - 1);
		expect(isRevealed()).toBe(true);
		advance(1);
		expect(isRevealed()).toBe(false);
	});

	it("rests for one second", () => {
		expect(CARD_DETAILS_HOVER_MS).toBe(1000);
	});

	it("collapses at once, without animation, when a chip is pressed", () => {
		render(<Harness />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(true);
		// The chip's frame stops bubbling, so only the capture phase sees it.
		fireEvent.pointerDown(screen.getByRole("button", { name: "Chip" }));
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toContain("transition-none");
		expect(reveal().className).not.toContain("duration-200");
	});

	it("ignores touch", () => {
		render(<Harness />);
		enter("touch");
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(false);
	});

	it("never reveals while a card is being dragged", () => {
		dnd.active = { id: "card-9" };
		render(<Harness />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(false);
	});

	it("clears its timer on unmount", () => {
		const view = render(<Harness />);
		enter();
		view.unmount();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("keeps the row open when its own button is pressed", () => {
		const onOpen = vi.fn();
		render(<Harness onOpen={onOpen} />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		const button = screen.getByRole("button", {
			name: "Open details for Ship it",
		});
		fireEvent.pointerDown(button);
		fireEvent.click(button);
		expect(isRevealed()).toBe(true);
		expect(onOpen).toHaveBeenCalledTimes(1);
	});

	it("collapses when a key is pressed on the card", () => {
		render(<Harness />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		fireEvent.keyDown(screen.getByRole("button", { name: "Chip" }), {
			key: "Enter",
		});
		expect(isRevealed()).toBe(false);
	});

	it("stays hidden while a chip popover is open", () => {
		render(<Harness busy />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(false);
	});

	it("stays hidden while a field on the card is focused", () => {
		render(<Harness />);
		screen.getByRole("textbox", { name: "Add an item" }).focus();
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(false);
	});

	it("still reveals when a chip button merely keeps focus", () => {
		render(<Harness />);
		screen.getByRole("button", { name: "Chip" }).focus();
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		expect(isRevealed()).toBe(true);
	});

	it("opens for keyboard focus and stays open without hover", () => {
		render(<Harness />);
		expect(reveal().className).toContain(
			"has-[:focus-visible]:grid-rows-[1fr]",
		);
		expect(reveal().className).toContain(
			"[@media(hover:none)]:grid-rows-[1fr]",
		);
	});

	it("reveals at once, with the slide, when the card body is clicked (#279)", () => {
		render(<Harness />);
		enter();
		const body = screen.getByText("Body text");
		fireEvent.pointerDown(body);
		fireEvent.click(body);
		expect(isRevealed()).toBe(true);
		expect(reveal().className).toContain("duration-200");
		expect(reveal().className).not.toMatch(/(^| )transition-none/);
	});

	it("keeps an open row open when the card body is clicked again", () => {
		render(<Harness />);
		enter();
		advance(CARD_DETAILS_HOVER_MS);
		const body = screen.getByText("Body text");
		fireEvent.pointerDown(body);
		fireEvent.click(body);
		expect(isRevealed()).toBe(true);
	});

	it("does not reveal when a control on the card is clicked", () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole("button", { name: "Plain" }));
		expect(isRevealed()).toBe(false);
	});

	it("does not reveal on a click while a card is being dragged", () => {
		dnd.active = { id: "card-9" };
		render(<Harness />);
		fireEvent.click(screen.getByText("Body text"));
		expect(isRevealed()).toBe(false);
	});

	it("does not reveal for a click inside a portaled popover", () => {
		render(<Harness />);
		fireEvent.click(screen.getByText("Popover text"));
		expect(isRevealed()).toBe(false);
	});
});
