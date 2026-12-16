import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api";
import { ToastProvider } from "../../shared/ToastContext";
import type { Card, Column } from "../../types";
import { BoardPageSurface } from "./BoardPageSurface";

const workspace = vi.hoisted(() => ({ id: 7 }));

vi.mock("../../shared/WorkspaceContext", () => ({
	useWorkspace: () => ({
		user: { id: 2 },
		activeWorkspaceId: workspace.id,
		activeWorkspace: { id: workspace.id, timezone: "UTC" },
		boardViewMode: "board",
		setBoardViewMode: vi.fn(),
	}),
}));

const BUG = {
	id: 20,
	kind: "label" as const,
	name: "Bug",
	position: 1,
	colour: "",
};
const DOCS = { ...BUG, id: 21, name: "Docs", position: 2 };

function card(id: number, title: string, overrides: Partial<Card> = {}): Card {
	return {
		id,
		columnId: 1,
		title,
		description: "",
		position: id,
		version: 1,
		createdAt: "2026-12-01T00:00:00Z",
		updatedAt: "2026-12-01T00:00:00Z",
		startedAt: null,
		doneAt: null,
		dueDate: null,
		assignees: [],
		...overrides,
	};
}

function column(
	id: number,
	title: string,
	cards: Card[],
	wipLimit: number | null = null,
): Column {
	return {
		id,
		title,
		position: id,
		wipLimit,
		policy: "",
		isDone: false,
		isSignable: false,
		signableAssigneeId: null,
		color: null,
		cards,
	};
}

function Fixture({ initial }: { initial: Column[] }) {
	const [columns, setColumns] = useState<Column[] | null>(initial);
	return (
		<BoardPageSurface
			board={{
				columns,
				setColumns,
				metrics: null,
				activity: [],
				loadError: false,
				refreshTick: 0,
				refresh: async () => {},
				cancelScheduledRefresh: () => {},
				saveCard: async () => "saved",
				deleteCard: async () => {},
				agentEvents: [],
				connectionRevision: 0,
				clearAgentEvents: () => {},
				clearFollowUpAgentEvents: () => {},
				ticketIntakeEvents: [],
				subscribeTrackerEvents: () => () => {},
				subscribeFocusEvents: () => () => {},
				subscribeCardEvents: () => () => {},
				subscribeMembershipEvents: () => () => {},
				refreshTrackerList: () => {},
				registerRefreshTrackerList: () => {},
			}}
		/>
	);
}

const board = [
	column(
		1,
		"Ready",
		[card(1, "Fix login", { labels: [BUG] }), card(2, "Write docs")],
		1,
	),
	column(2, "Doing", [card(3, "Polish header")]),
];

function view(initial: Column[] = board) {
	return (
		<MemoryRouter>
			<ToastProvider>
				<Fixture initial={initial} />
			</ToastProvider>
		</MemoryRouter>
	);
}

async function renderBoard(initial: Column[] = board) {
	let result: ReturnType<typeof render> | undefined;
	await act(async () => {
		result = render(view(initial));
	});
	return result!;
}

function openFilters() {
	fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
}
function chooseLabel(value: string) {
	openFilters();
	fireEvent.change(
		within(screen.getByRole("group", { name: "Filter cards" })).getByRole(
			"combobox",
			{ name: "Filter by label" },
		),
		{ target: { value } },
	);
}

beforeEach(() => {
	workspace.id = 7;
	localStorage.clear();
	vi.spyOn(api, "getWorkspaceMembers").mockResolvedValue({ members: [] });
	vi.spyOn(api, "listTrackerVocabularies").mockImplementation(
		async (_workspaceId, kind) => (kind === "label" ? [BUG, DOCS] : []),
	);
	vi.spyOn(api, "listTrackerProjects").mockResolvedValue([]);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("BoardPageSurface filters", () => {
	it("restores saved filters, folded columns and density after remounting", async () => {
		const rendered = await renderBoard();
		const click = (name: string) =>
			fireEvent.click(screen.getByRole("button", { name }));
		const density = () =>
			screen.getByRole("combobox", {
				name: "Card density",
			}) as HTMLSelectElement;
		fireEvent.change(density(), { target: { value: "Compact" } });
		click("Collapse Doing column");
		expect(screen.queryByText("Polish header")).toBeNull();
		chooseLabel("20");
		expect(
			screen.getByRole("button", { name: /^Filters/ }).textContent,
		).toContain("1");
		fireEvent.change(screen.getByLabelText("View name"), {
			target: { value: "Bug triage" },
		});
		click("Save view");
		fireEvent.keyDown(screen.getByLabelText("View name"), { key: "Escape" });
		expect(screen.queryByLabelText("View name")).toBeNull();
		click("Expand Doing column");
		fireEvent.change(density(), { target: { value: "Comfortable" } });
		rendered.unmount();
		await renderBoard();
		expect(density().value).toBe("Comfortable");
		expect(screen.getByText("Write docs")).toBeTruthy();
		openFilters();
		click("Bug triage");
		expect(density().value).toBe("Compact");
		expect(screen.queryByText("Write docs")).toBeNull();
		expect(
			screen.getByRole("button", { name: "Expand Doing column" }),
		).toBeTruthy();
	});
	it("keeps views in their workspace and confirms deletion", async () => {
		const { rerender } = await renderBoard();
		openFilters();
		fireEvent.change(screen.getByLabelText("View name"), {
			target: { value: "Daily review" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save view" }));
		workspace.id = 8;
		await act(async () => rerender(view()));
		openFilters();
		expect(screen.queryByText("Daily review")).toBeNull();
		workspace.id = 7;
		await act(async () => rerender(view()));
		openFilters();
		const remove = screen.getByRole("button", {
			name: "Delete view Daily review",
		});
		const confirm = vi
			.fn()
			.mockReturnValueOnce(false)
			.mockReturnValueOnce(true);
		vi.stubGlobal("confirm", confirm);
		fireEvent.click(remove);
		expect(screen.getByText("Daily review")).toBeTruthy();
		fireEvent.click(remove);
		expect(confirm).toHaveBeenCalledTimes(2);
		expect(screen.queryByText("Daily review")).toBeNull();
	});
	it("hides non-matching cards while WIP warnings keep the full board", async () => {
		await renderBoard();
		expect(screen.getByText("WIP over in 1 column")).toBeTruthy();

		chooseLabel("20");

		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.queryByText("Write docs")).toBeNull();
		expect(screen.queryByText("Polish header")).toBeNull();
		expect(screen.getByText("WIP over in 1 column")).toBeTruthy();
	});

	it("starts a switched workspace without the previous filters", async () => {
		const { rerender } = await renderBoard();
		chooseLabel("20");
		expect(screen.queryByText("Write docs")).toBeNull();

		workspace.id = 8;
		await act(async () => {
			rerender(view());
		});

		expect(screen.getByText("Write docs")).toBeTruthy();
		openFilters();
		expect(
			(
				screen.getByRole("combobox", {
					name: "Filter by label",
				}) as HTMLSelectElement
			).value,
		).toBe("");
	});

	it("says no cards match, then Clear all brings every card back", async () => {
		await renderBoard();
		chooseLabel("21");

		expect(screen.getByText("No cards match these filters.")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Ready" })).toBeTruthy();
		expect(screen.getAllByText("No matching cards")).toHaveLength(2);

		fireEvent.click(screen.getByRole("button", { name: "Clear all" }));

		expect(screen.queryByText("No cards match these filters.")).toBeNull();
		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.getByText("Write docs")).toBeTruthy();
		expect(screen.getByText("Polish header")).toBeTruthy();
	});

	it("removes one filter from its badge and keeps the others", async () => {
		await renderBoard();
		chooseLabel("20");
		fireEvent.click(screen.getByRole("button", { name: "Due this week" }));
		expect(screen.queryByText("Fix login")).toBeNull();

		fireEvent.click(
			screen.getByRole("button", { name: "Remove filter Due this week" }),
		);

		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.queryByText("Write docs")).toBeNull();
	});

	it("keeps the empty board message apart from a no-match one", async () => {
		await renderBoard([column(1, "Ready", []), column(2, "Doing", [])]);
		chooseLabel("20");

		expect(screen.queryByText("No cards match these filters.")).toBeNull();
		expect(screen.getAllByText("Nothing here yet.")).toHaveLength(2);
	});
});
