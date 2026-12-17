// @vitest-environment node

import { describe, expect, it } from "vitest";
import {
	computePopoverPosition,
	POPOVER_GAP,
	POPOVER_WIDTH,
} from "./popoverPlacement";

const trigger = { top: 400, left: 100, right: 124, bottom: 424 };

describe("computePopoverPosition", () => {
	it("opens below the trigger when there is enough space", () => {
		const position = computePopoverPosition({
			trigger,
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 200,
			viewportWidth: 800,
			viewportHeight: 900,
		});

		expect(position.placement).toBe("below");
		expect(position.top).toBe(trigger.bottom + POPOVER_GAP);
		expect(position.left).toBe(trigger.left);
	});

	it("flips above when there is not enough space below", () => {
		const position = computePopoverPosition({
			trigger: { top: 700, left: 100, right: 124, bottom: 724 },
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 200,
			viewportWidth: 800,
			viewportHeight: 800,
		});

		expect(position.placement).toBe("above");
		expect(position.top).toBe(700 - 200 - POPOVER_GAP);
	});

	it("anchors to the trigger right edge when align is right", () => {
		const position = computePopoverPosition({
			trigger: { top: 400, left: 300, right: 324, bottom: 424 },
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 200,
			align: "right",
			viewportWidth: 800,
			viewportHeight: 900,
		});

		expect(position.left).toBe(324 - POPOVER_WIDTH);
	});

	it("clamps horizontally inside the viewport", () => {
		const position = computePopoverPosition({
			trigger: { top: 100, left: 760, right: 784, bottom: 124 },
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 200,
			viewportWidth: 800,
			viewportHeight: 900,
		});

		expect(position.left).toBe(800 - POPOVER_WIDTH - 8);
	});

	it("keeps a tall popover inside a short viewport when placed above", () => {
		const position = computePopoverPosition({
			trigger: { top: 300, left: 100, right: 124, bottom: 324 },
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 400,
			viewportWidth: 320,
			viewportHeight: 350,
		});

		expect(position.placement).toBe("above");
		expect(position.top).toBeGreaterThanOrEqual(8);
		expect(position.top + position.maxHeight).toBeLessThanOrEqual(342);
		expect(position.maxHeight).toBe(300 - 8 - POPOVER_GAP);
	});

	it("limits a tall popover placed below to the space under the trigger", () => {
		const position = computePopoverPosition({
			trigger: { top: 40, left: 100, right: 124, bottom: 64 },
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 400,
			viewportWidth: 320,
			viewportHeight: 350,
		});

		expect(position.placement).toBe("below");
		expect(position.top).toBe(64 + POPOVER_GAP);
		expect(position.maxHeight).toBe(350 - 64 - 8 - POPOVER_GAP);
	});

	it("never reports a negative max height", () => {
		const position = computePopoverPosition({
			trigger: { top: 4, left: 100, right: 124, bottom: 2 },
			popoverWidth: POPOVER_WIDTH,
			popoverHeight: 200,
			viewportWidth: 320,
			viewportHeight: 0,
		});

		expect(position.maxHeight).toBeGreaterThanOrEqual(0);
		expect(position.top).toBeGreaterThanOrEqual(0);
	});
});

it("environment contract: node without DOM", () => {
	expect(typeof window).toBe("undefined");
	expect(typeof document).toBe("undefined");
	expect(process.env.NODE_ENV).toBe("test");
});
