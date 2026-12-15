import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BoardOverview } from "./BoardOverview";

afterEach(cleanup);

it("shows the filtered counts and opens the matching overdue cards in one click", () => {
	const onSelect = vi.fn();
	render(
		<BoardOverview
			summary={{
				total: 38,
				done: 14,
				percentDone: 37,
				inProgress: 4,
				inReview: 5,
				overdue: 2,
			}}
			filtered
			active={null}
			onSelect={onSelect}
		/>,
	);

	expect(screen.getByText("Filtered results")).toBeTruthy();
	expect(screen.getByRole("button", { name: "14/38 done (37%)" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "4 in progress" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "5 in review" })).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "2 overdue" }));
	expect(onSelect).toHaveBeenCalledWith("overdue");
});

it("labels an empty result with no completion percentage", () => {
	render(
		<BoardOverview
			summary={{
				total: 0,
				done: 0,
				percentDone: null,
				inProgress: 0,
				inReview: 0,
				overdue: 0,
			}}
			filtered
			active={null}
			onSelect={vi.fn()}
		/>,
	);

	expect(screen.getByText("0 tasks")).toBeTruthy();
	expect(screen.queryByText(/%/)).toBeNull();
});
