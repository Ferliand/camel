import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TrackerPropertyPicker } from "./TrackerPropertyPicker";

const options = [
	{ id: "status", label: "Status", selected: true },
	{ id: "project", label: "Project", selected: false },
	{ id: "priority", label: "Priority", selected: false },
];

const heightDescriptor = Object.getOwnPropertyDescriptor(window, "innerHeight");

afterEach(() => {
	cleanup();
	if (heightDescriptor)
		Object.defineProperty(window, "innerHeight", heightDescriptor);
	vi.restoreAllMocks();
});

function renderPicker(fitViewport?: boolean) {
	return render(
		<TrackerPropertyPicker
			placeholder="Group by"
			triggerLabel="Group by: Status"
			value="Group by: Status"
			icon={null}
			searchPlaceholder="Group by…"
			options={options}
			open
			onOpenChange={vi.fn()}
			onSelect={vi.fn()}
			{...(fitViewport ? { fitViewport } : {})}
		/>,
	);
}

function panelOf() {
	return screen.getByRole("listbox", { name: "Group by" }).parentElement!;
}

describe("TrackerPropertyPicker fitViewport (#253)", () => {
	it("limits the chip panel to the space below the trigger in a short viewport", () => {
		Object.defineProperty(window, "innerHeight", {
			configurable: true,
			value: 350,
		});
		vi.spyOn(
			HTMLButtonElement.prototype,
			"getBoundingClientRect",
		).mockReturnValue(
			DOMRect.fromRect({ x: 16, y: 176, width: 160, height: 44 }),
		);

		renderPicker(true);

		const panel = panelOf();
		expect(panel.className).toContain("top-full");
		const maxHeight = Number.parseFloat(panel.style.maxHeight);
		expect(maxHeight).toBeGreaterThan(0);
		expect(maxHeight).toBeLessThanOrEqual(350 - 220 - 8 - 6);
		expect(
			screen.getByRole("listbox", { name: "Group by" }).className,
		).toContain("min-h-0");
	});

	it("leaves other chip pickers as they were", () => {
		renderPicker();

		const panel = panelOf();
		expect(panel.className).toContain("top-full");
		expect(panel.style.maxHeight).toBe("");
	});
});
