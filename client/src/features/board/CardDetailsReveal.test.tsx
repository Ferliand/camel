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
	CARD_DETAILS_LEAVE_MS,
	CARD_DETAILS_SLIDE_MS,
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
			onPointerMove={details.onPointerMove}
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
// Clicks away from (0, 0) so a later bare pointerLeave counts as a real move.
const clickBody = () => {
	const body = screen.getByText("Body text");
	fireEvent.pointerDown(body, { clientX: 5, clientY: 5 });
	fireEvent.click(body, { clientX: 5, clientY: 5 });
};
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
		Reflect.deleteProperty(Element.prototype, "scrollIntoView");
	});

	it("never reveals on hover alone, however long the pointer rests", () => {
		render(<Harness />);
		enter();
		advance(5000);
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toContain("grid-rows-[0fr]");
	});

	it("collapses shortly after the pointer leaves a clicked card", () => {
		render(<Harness />);
		enter();
		clickBody();
		fireEvent.pointerLeave(screen.getByTestId("card"));
		advance(CARD_DETAILS_LEAVE_MS - 1);
		expect(isRevealed()).toBe(true);
		advance(1);
		expect(isRevealed()).toBe(false);
	});

	it("stays open when the pointer comes back before the collapse", () => {
		render(<Harness />);
		enter();
		clickBody();
		fireEvent.pointerLeave(screen.getByTestId("card"));
		advance(CARD_DETAILS_LEAVE_MS - 1);
		enter();
		advance(CARD_DETAILS_LEAVE_MS);
		expect(isRevealed()).toBe(true);
	});

	it("slides closed when a chip is pressed while the row is open", () => {
		render(<Harness />);
		enter();
		clickBody();
		expect(isRevealed()).toBe(true);
		// The chip's frame stops bubbling, so only the capture phase sees it.
		fireEvent.pointerDown(screen.getByRole("button", { name: "Chip" }));
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toContain("duration-200");
		expect(reveal().className).not.toMatch(/(^| )transition-none/);
	});

	it("slides closed when the card body is clicked while the row is open", () => {
		render(<Harness />);
		clickBody();
		clickBody();
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toContain("duration-200");
		expect(reveal().className).not.toMatch(/(^| )transition-none/);
	});

	it("snaps closed once a press on an open row starts to move", () => {
		render(<Harness />);
		clickBody();
		const body = screen.getByText("Body text");
		fireEvent.pointerDown(body, { clientX: 10, clientY: 10 });
		fireEvent.pointerMove(body, { clientX: 11, clientY: 10, buttons: 1 });
		expect(reveal().className).not.toMatch(/(^| )transition-none/);
		fireEvent.pointerMove(body, { clientX: 12, clientY: 11, buttons: 1 });
		expect(reveal().className).toMatch(/(^| )transition-none/);
	});

	it("snaps closed on a single large first move", () => {
		render(<Harness />);
		clickBody();
		const body = screen.getByText("Body text");
		fireEvent.pointerDown(body, { clientX: 10, clientY: 10 });
		fireEvent.pointerMove(body, { clientX: 30, clientY: 10, buttons: 1 });
		expect(reveal().className).toMatch(/(^| )transition-none/);
	});

	it("stays hidden after a jittery click on an open row", () => {
		render(<Harness />);
		clickBody();
		const body = screen.getByText("Body text");
		fireEvent.pointerDown(body, { clientX: 10, clientY: 10 });
		fireEvent.pointerMove(body, { clientX: 11, clientY: 10, buttons: 1 });
		fireEvent.click(body, { clientX: 11, clientY: 10 });
		expect(isRevealed()).toBe(false);
		expect(reveal().className).not.toMatch(/(^| )transition-none/);
	});

	it("collapses at once on a right-click instead of sliding", () => {
		render(<Harness />);
		clickBody();
		fireEvent.pointerDown(screen.getByText("Body text"), { button: 2 });
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toMatch(/(^| )transition-none/);
	});

	it("ignores a leave caused by content scrolling under a still pointer", () => {
		render(<Harness />);
		const card = screen.getByTestId("card");
		const body = screen.getByText("Body text");
		fireEvent.pointerMove(body, { clientX: 40, clientY: 90 });
		fireEvent.pointerDown(body, { clientX: 40, clientY: 90 });
		fireEvent.click(body, { clientX: 40, clientY: 90 });
		fireEvent.pointerLeave(card, { clientX: 40, clientY: 90 });
		advance(CARD_DETAILS_LEAVE_MS);
		expect(isRevealed()).toBe(true);
	});

	it("still collapses when the pointer really moves out", () => {
		render(<Harness />);
		const card = screen.getByTestId("card");
		const body = screen.getByText("Body text");
		fireEvent.pointerDown(body, { clientX: 40, clientY: 90 });
		fireEvent.click(body, { clientX: 40, clientY: 90 });
		fireEvent.pointerLeave(card, { clientX: 40, clientY: 140 });
		advance(CARD_DETAILS_LEAVE_MS);
		expect(isRevealed()).toBe(false);
	});

	it("ignores pointer moves without a press", () => {
		render(<Harness />);
		clickBody();
		fireEvent.pointerMove(screen.getByText("Body text"), {
			clientX: 50,
			clientY: 50,
		});
		expect(isRevealed()).toBe(true);
		expect(reveal().className).not.toMatch(/(^| )transition-none/);
	});

	it("snaps closed when a drag starts mid-slide", () => {
		const view = render(<Harness />);
		clickBody();
		fireEvent.pointerDown(screen.getByText("Body text"));
		dnd.active = { id: "card-9" };
		view.rerender(<Harness />);
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toMatch(/(^| )transition-none/);
	});

	it("clears its timer on unmount", () => {
		const view = render(<Harness />);
		enter();
		clickBody();
		fireEvent.pointerLeave(screen.getByTestId("card"));
		view.unmount();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("keeps the row open when its own button is pressed", () => {
		const onOpen = vi.fn();
		render(<Harness onOpen={onOpen} />);
		enter();
		clickBody();
		const button = screen.getByRole("button", {
			name: "Open details for Ship it",
		});
		fireEvent.pointerDown(button);
		fireEvent.click(button);
		expect(isRevealed()).toBe(true);
		expect(onOpen).toHaveBeenCalledTimes(1);
	});

	it("collapses at once when a key is pressed on the card", () => {
		render(<Harness />);
		enter();
		clickBody();
		fireEvent.keyDown(screen.getByRole("button", { name: "Chip" }), {
			key: "Enter",
		});
		expect(isRevealed()).toBe(false);
		expect(reveal().className).toMatch(/(^| )transition-none/);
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

	it("hides the row when the card body is clicked while it is open", () => {
		render(<Harness />);
		enter();
		clickBody();
		expect(isRevealed()).toBe(true);
		clickBody();
		expect(isRevealed()).toBe(false);
	});

	it("opens again on the next click after hiding", () => {
		render(<Harness />);
		clickBody();
		clickBody();
		clickBody();
		expect(isRevealed()).toBe(true);
	});

	it("still opens on click after a press that turned into a drag", () => {
		const view = render(<Harness />);
		clickBody();
		fireEvent.pointerDown(screen.getByText("Body text"));
		dnd.active = { id: "card-9" };
		view.rerender(<Harness />);
		dnd.active = null;
		view.rerender(<Harness />);
		fireEvent.click(screen.getByText("Body text"));
		expect(isRevealed()).toBe(true);
	});

	it("still opens on a bare click after a press that left the card", () => {
		render(<Harness />);
		clickBody();
		fireEvent.pointerDown(screen.getByText("Body text"));
		fireEvent.pointerLeave(screen.getByTestId("card"), { clientY: 200 });
		fireEvent.click(screen.getByText("Body text"));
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

	describe("keeps the opened row on screen", () => {
		let scrollIntoView: ReturnType<typeof vi.fn>;
		beforeEach(() => {
			scrollIntoView = vi.fn();
			Element.prototype.scrollIntoView =
				scrollIntoView as unknown as Element["scrollIntoView"];
		});

		it("scrolls the row into view once the slide finishes", () => {
			render(<Harness />);
			clickBody();
			advance(CARD_DETAILS_SLIDE_MS - 1);
			expect(scrollIntoView).not.toHaveBeenCalled();
			advance(1);
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
			expect(scrollIntoView).toHaveBeenCalledWith({
				block: "nearest",
				inline: "nearest",
				behavior: "smooth",
			});
		});

		it("does not scroll when a click hides the row", () => {
			render(<Harness />);
			clickBody();
			advance(CARD_DETAILS_SLIDE_MS);
			scrollIntoView.mockClear();
			clickBody();
			advance(CARD_DETAILS_SLIDE_MS);
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it("leaves room for the card and column padding below the row", () => {
			render(<Harness />);
			expect(reveal().className).toContain("scroll-mb-5");
		});

		it("never scrolls on hover alone", () => {
			render(<Harness />);
			enter();
			advance(5000);
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it("cancels the scroll when the row collapses mid-slide", () => {
			render(<Harness />);
			clickBody();
			advance(CARD_DETAILS_SLIDE_MS - 1);
			fireEvent.pointerDown(screen.getByRole("button", { name: "Chip" }));
			advance(CARD_DETAILS_SLIDE_MS);
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it("cancels the scroll when a drag starts mid-slide", () => {
			const view = render(<Harness />);
			clickBody();
			dnd.active = { id: "card-9" };
			view.rerender(<Harness />);
			advance(CARD_DETAILS_SLIDE_MS);
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it("clears a pending scroll on unmount", () => {
			const view = render(<Harness />);
			clickBody();
			view.unmount();
			expect(vi.getTimerCount()).toBe(0);
		});

		it("scrolls at once, without smoothing, under reduced motion", () => {
			const original = window.matchMedia;
			window.matchMedia = ((query: string) => ({
				matches: query.includes("prefers-reduced-motion"),
				media: query,
				addEventListener: () => {},
				removeEventListener: () => {},
			})) as unknown as typeof window.matchMedia;
			try {
				render(<Harness />);
				clickBody();
				advance(0);
				expect(scrollIntoView).toHaveBeenCalledWith({
					block: "nearest",
					inline: "nearest",
					behavior: "auto",
				});
			} finally {
				window.matchMedia = original;
			}
		});
	});
});
