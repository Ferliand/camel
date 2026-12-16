import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TrashZone from "./TrashZone";

const droppable = vi.hoisted(() => ({ isOver: false }));

vi.mock("@dnd-kit/core", () => ({
	useDroppable: () => ({ setNodeRef: () => {}, isOver: droppable.isOver }),
}));

const circle = (container: HTMLElement) =>
	container.querySelector<HTMLElement>("[data-trash-circle]");

describe("TrashZone", () => {
	beforeEach(() => {
		droppable.isOver = false;
	});

	it("keeps the circle hidden while a card is dragged outside the header", () => {
		const { container } = render(<TrashZone visible />);
		expect(circle(container)?.getAttribute("aria-hidden")).toBe("true");
		expect(circle(container)?.classList.contains("opacity-0")).toBe(true);
	});

	it("shows the circle once the dragged card reaches the header", () => {
		droppable.isOver = true;
		const { container } = render(<TrashZone visible />);
		expect(circle(container)?.getAttribute("aria-hidden")).toBe("false");
		expect(circle(container)?.classList.contains("opacity-100")).toBe(true);
	});

	it("stays hidden when no card is being dragged", () => {
		droppable.isOver = true;
		const { container } = render(<TrashZone visible={false} />);
		expect(circle(container)?.getAttribute("aria-hidden")).toBe("true");
	});
});
