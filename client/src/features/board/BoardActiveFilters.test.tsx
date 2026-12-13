import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loaders = vi.hoisted(() => ({
	getWorkspaceMembers: vi.fn(),
	listTrackerVocabularies: vi.fn(),
	listTrackerProjects: vi.fn(),
}));

vi.mock("../../api", () => ({ api: loaders }));

import { TaskMetadataCatalogProvider } from "../../shared/TaskMetadataCatalogProvider";
import { BoardActiveFilters } from "./BoardActiveFilters";
import { type BoardCardFilters, EMPTY_BOARD_FILTERS } from "./boardCardFilters";

beforeEach(() => {
	loaders.getWorkspaceMembers.mockResolvedValue({
		members: [
			{ userId: 4, username: "ana", displayName: "Ana", role: "member" },
		],
	});
	loaders.listTrackerVocabularies.mockImplementation(
		(_workspaceId: number, kind: string) =>
			Promise.resolve(
				kind === "label"
					? [{ id: 20, kind: "label", name: "Bug", position: 1, colour: "" }]
					: [],
			),
	);
	loaders.listTrackerProjects.mockResolvedValue([
		{
			id: 9,
			name: "Web",
			startDate: null,
			endDate: null,
			position: 1,
			version: 1,
			phases: [],
		},
	]);
});

afterEach(cleanup);

const BUG_AND_WEEK: BoardCardFilters = {
	...EMPTY_BOARD_FILTERS,
	labelId: 20,
	dueThisWeek: true,
};

async function renderRow(
	filters: BoardCardFilters,
	options: { noMatches?: boolean } = {},
) {
	const onChange = vi.fn();
	const clearFocusRef = createRef<HTMLButtonElement>();
	const view = (next: BoardCardFilters) => (
		<TaskMetadataCatalogProvider workspaceId={7}>
			<button type="button" ref={clearFocusRef}>
				Filter target
			</button>
			<BoardActiveFilters
				filters={next}
				onChange={onChange}
				noMatches={options.noMatches ?? false}
				focusAfterClearRef={clearFocusRef}
			/>
		</TaskMetadataCatalogProvider>
	);
	let rerender: (ui: React.ReactElement) => void = () => {};
	await act(async () => {
		rerender = render(view(filters)).rerender;
	});
	return {
		onChange,
		rerenderWith: async (next: BoardCardFilters) => {
			await act(async () => rerender(view(next)));
		},
	};
}

describe("BoardActiveFilters", () => {
	it("shows nothing while no filter is active", async () => {
		await renderRow(EMPTY_BOARD_FILTERS);

		expect(screen.queryByRole("group", { name: "Active filters" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
	});

	it("shows a removable badge per active filter and a Clear all link", async () => {
		const { onChange } = await renderRow(BUG_AND_WEEK);
		const row = screen.getByRole("group", { name: "Active filters" });

		fireEvent.click(
			within(row).getByRole("button", { name: "Remove filter Label: Bug" }),
		);
		expect(onChange).toHaveBeenLastCalledWith({
			...BUG_AND_WEEK,
			labelId: null,
		});

		fireEvent.click(
			within(row).getByRole("button", { name: "Remove filter Due this week" }),
		);
		expect(onChange).toHaveBeenLastCalledWith({
			...BUG_AND_WEEK,
			dueThisWeek: false,
		});

		fireEvent.click(within(row).getByRole("button", { name: "Clear all" }));
		expect(onChange).toHaveBeenLastCalledWith(EMPTY_BOARD_FILTERS);
	});

	it("names assignee and project filters, and an id the catalog lacks", async () => {
		await renderRow({
			...EMPTY_BOARD_FILTERS,
			assigneeId: 4,
			projectId: 99,
		});

		expect(
			screen.getByRole("button", { name: "Remove filter Assignee: Ana" }),
		).toBeTruthy();
		expect(
			screen.getByRole("button", {
				name: "Remove filter Project: Unavailable",
			}),
		).toBeTruthy();
	});

	it("says when no card matches", async () => {
		await renderRow(BUG_AND_WEEK);
		expect(screen.queryByText("No cards match these filters.")).toBeNull();
		cleanup();

		await renderRow(BUG_AND_WEEK, { noMatches: true });
		expect(screen.getByText("No cards match these filters.")).toBeTruthy();
	});

	it("keeps keyboard focus in the row after a filter is removed", async () => {
		const { rerenderWith } = await renderRow(BUG_AND_WEEK);
		const label = screen.getByRole("button", {
			name: "Remove filter Label: Bug",
		});
		label.focus();
		fireEvent.click(label);
		await rerenderWith({ ...BUG_AND_WEEK, labelId: null });

		expect(document.activeElement?.getAttribute("aria-label")).toBe(
			"Remove filter Due this week",
		);

		fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
		await rerenderWith(EMPTY_BOARD_FILTERS);

		expect(document.activeElement?.textContent).toBe("Filter target");
	});
});
