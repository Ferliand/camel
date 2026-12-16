import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import TrackerListToolbar from "./TrackerListToolbar";

afterEach(cleanup);

describe("TrackerListToolbar (#253)", () => {
	it("draws the search border with the accessible field token", () => {
		render(
			<TrackerListToolbar
				searchLabel="Search items"
				noun="item"
				visibleCount={0}
				search=""
				onSearchChange={vi.fn()}
				createLabel="New item"
				onCreate={vi.fn()}
			/>,
		);

		const input = screen.getByRole("searchbox", { name: "Search items" });
		expect(input.className).toContain("border-field");
		expect(input.className).toContain("hover:border-field-hover");
		expect(input.className).not.toContain("border-neutral-300");
	});
});
