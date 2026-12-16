import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

function renderPicker(fitViewport?: boolean, inFlow?: boolean) {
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
			{...(inFlow ? { inFlow } : {})}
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

describe("TrackerPropertyPicker search field (#253)", () => {
	it("keeps a visible label while typing and shows a focus outline", () => {
		renderPicker();

		const visibleLabel = screen.getByText("Group by", {
			selector: "label span",
		});
		const input = screen.getByRole("combobox", { name: "Group by…" });
		expect(visibleLabel.closest("label")?.contains(input)).toBe(true);
		expect(input.className).toContain("focus-visible:outline-2");
		expect(input.className).not.toMatch(
			/(^|\s)(focus:)?outline-(none|hidden)(\s|$)/,
		);
	});
});

describe("TrackerPropertyPicker inFlow (#253)", () => {
	let scrollIntoView: ReturnType<typeof vi.fn>;

	afterEach(() => {
		Reflect.deleteProperty(Element.prototype, "scrollIntoView");
	});

	function stubScroll() {
		scrollIntoView = vi.fn();
		Element.prototype.scrollIntoView =
			scrollIntoView as unknown as Element["scrollIntoView"];
	}

	it("opens the chip panel in the page flow and scrolls it into view", () => {
		stubScroll();

		renderPicker(false, true);

		const panel = panelOf();
		expect(panel.className).not.toContain("absolute");
		expect(panel.className).toContain("relative");
		expect(panel.className).toContain("w-full");
		expect(panel.className).not.toContain("w-60");
		expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
	});

	it("keeps other chip panels floating without scrolling them", () => {
		stubScroll();

		renderPicker();

		expect(panelOf().className).toContain("absolute");
		expect(scrollIntoView).not.toHaveBeenCalled();
	});
});

describe("TrackerPropertyPicker Escape (#253)", () => {
	it("marks Escape as handled so the surrounding panel stays open", () => {
		const onOpenChange = vi.fn();
		render(
			<TrackerPropertyPicker
				placeholder="Labels"
				triggerLabel="Labels"
				icon={null}
				searchPlaceholder="Change or add labels…"
				options={options}
				open
				onOpenChange={onOpenChange}
				onSelect={vi.fn()}
			/>,
		);

		const notCancelled = fireEvent.keyDown(
			screen.getByRole("combobox", { name: "Change or add labels…" }),
			{ key: "Escape" },
		);

		expect(notCancelled).toBe(false);
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});
});
