import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loaders = vi.hoisted(() => ({
	getWorkspaceMembers: vi.fn(),
	listTrackerVocabularies: vi.fn(),
	listTrackerProjects: vi.fn(),
}));

vi.mock("../../api", () => ({ api: loaders }));

import { TaskMetadataCatalogProvider } from "../../shared/TaskMetadataCatalogProvider";
import { BoardFilterControls } from "./BoardFilterControls";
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

async function renderControls(filters: BoardCardFilters = EMPTY_BOARD_FILTERS) {
	const onChange = vi.fn();
	await act(async () => {
		render(
			<TaskMetadataCatalogProvider workspaceId={7}>
				<BoardFilterControls filters={filters} onChange={onChange} />
			</TaskMetadataCatalogProvider>,
		);
	});
	return {
		onChange,
		group: screen.getByRole("group", { name: "Filter cards" }),
	};
}

describe("BoardFilterControls", () => {
	it("offers the workspace's labels, members and projects", async () => {
		const { group } = await renderControls();

		const label = within(group).getByRole("combobox", {
			name: "Filter by label",
		});
		expect(
			within(label).getByRole("option", { name: "Any label" }),
		).toBeTruthy();
		expect(within(label).getByRole("option", { name: "Bug" })).toBeTruthy();
		expect(
			within(
				within(group).getByRole("combobox", { name: "Filter by assignee" }),
			).getByRole("option", { name: "Ana" }),
		).toBeTruthy();
		expect(
			within(
				within(group).getByRole("combobox", { name: "Filter by project" }),
			).getByRole("option", { name: "Web" }),
		).toBeTruthy();
	});

	it("reports each change merged into the current filters", async () => {
		const { group, onChange } = await renderControls({
			...EMPTY_BOARD_FILTERS,
			projectId: 9,
		});

		fireEvent.change(
			within(group).getByRole("combobox", { name: "Filter by label" }),
			{ target: { value: "20" } },
		);
		expect(onChange).toHaveBeenLastCalledWith({
			...EMPTY_BOARD_FILTERS,
			projectId: 9,
			labelId: 20,
		});

		fireEvent.change(
			within(group).getByRole("combobox", { name: "Filter by assignee" }),
			{ target: { value: "4" } },
		);
		expect(onChange).toHaveBeenLastCalledWith({
			...EMPTY_BOARD_FILTERS,
			projectId: 9,
			assigneeId: 4,
		});

		fireEvent.change(
			within(group).getByRole("combobox", { name: "Filter by project" }),
			{ target: { value: "" } },
		);
		expect(onChange).toHaveBeenLastCalledWith(EMPTY_BOARD_FILTERS);
	});

	it("toggles Due this week", async () => {
		const { group, onChange } = await renderControls();
		const toggle = within(group).getByRole("button", { name: "Due this week" });
		expect(toggle.getAttribute("aria-pressed")).toBe("false");

		fireEvent.click(toggle);
		expect(onChange).toHaveBeenLastCalledWith({
			...EMPTY_BOARD_FILTERS,
			dueThisWeek: true,
		});
	});
});
