import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModeSwitcher } from "./ModeSwitcher";

afterEach(cleanup);

describe("ModeSwitcher", () => {
	it("slides one surface indicator under the active mode", () => {
		const view = render(<ModeSwitcher mode="kanban" onSwitch={vi.fn()} />);
		const indicator = screen.getByTestId("mode-indicator");
		expect(indicator.getAttribute("style")).toContain("translateX(0)");
		for (const token of [
			"bg-surface",
			"transition-transform",
			"duration-200",
			"ease-[cubic-bezier(0.23,1,0.32,1)]",
			"motion-reduce:transition-none",
		])
			expect(indicator.className).toContain(token);

		view.rerender(<ModeSwitcher mode="agent" onSwitch={vi.fn()} />);
		expect(
			screen.getByTestId("mode-indicator").getAttribute("style"),
		).toContain("translateX(calc(100% + 0.25rem))");
	});

	it("marks the active mode and leaves the fill to the indicator", () => {
		const onSwitch = vi.fn();
		render(<ModeSwitcher mode="kanban" onSwitch={onSwitch} />);
		const kanban = screen.getByRole("button", { name: "Kanban" });
		const agent = screen.getByRole("button", { name: "Agent" });
		expect(kanban.getAttribute("aria-pressed")).toBe("true");
		expect(agent.getAttribute("aria-pressed")).toBe("false");
		for (const button of [kanban, agent])
			expect(button.className).not.toContain("bg-surface");
		fireEvent.click(agent);
		expect(onSwitch).toHaveBeenCalledWith("agent");
	});

	it("rail variant: named icon buttons in a Mode group (#253)", () => {
		render(<ModeSwitcher variant="rail" mode="agent" onSwitch={vi.fn()} />);
		const group = screen.getByRole("group", { name: "Mode" });
		const kanban = within(group).getByRole("button", { name: "Kanban" });
		const agent = within(group).getByRole("button", { name: "Agent" });
		expect(kanban.getAttribute("aria-pressed")).toBe("false");
		expect(agent.getAttribute("aria-pressed")).toBe("true");
		expect(kanban.className).toContain("size-10");
	});

	it("touch variant: 44px mode buttons (#253)", () => {
		render(<ModeSwitcher variant="touch" mode="kanban" onSwitch={vi.fn()} />);
		for (const name of ["Kanban", "Agent"])
			expect(screen.getByRole("button", { name }).className).toContain(
				"min-h-11",
			);
	});
});
