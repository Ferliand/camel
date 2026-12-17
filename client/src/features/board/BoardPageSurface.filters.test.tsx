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

const workspace = vi.hoisted(() => ({
	id: 7,
	viewMode: "board" as "board" | "list" | "timeline",
}));

vi.mock("../../shared/WorkspaceContext", () => ({
	useWorkspace: () => ({
		user: { id: 2 },
		activeWorkspaceId: workspace.id,
		activeWorkspace: { id: workspace.id, timezone: "UTC" },
		boardViewMode: workspace.viewMode,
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
		statusRole: "backlog" as const,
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

function filterPanel() {
	const trigger = screen.getByRole("button", { name: /^Filters/ });
	if (trigger.getAttribute("aria-expanded") !== "true")
		fireEvent.click(trigger);
	return screen.getByRole("group", { name: "Filter cards" });
}

function chooseLabel(name: string) {
	fireEvent.click(
		within(
			within(filterPanel()).getByRole("group", { name: "Label" }),
		).getByRole("button", { name }),
	);
}

beforeEach(() => {
	workspace.id = 7;
	localStorage.clear();
	workspace.viewMode = "board";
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
		click("Edit Doing column");
		click("Fold Doing column");
		expect(screen.queryByText("Polish header")).toBeNull();
		chooseLabel("Bug");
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
		filterPanel();
		click("Bug triage");
		expect(density().value).toBe("Compact");
		expect(screen.queryByText("Write docs")).toBeNull();
		expect(
			screen.getByRole("button", { name: "Expand Doing column" }),
		).toBeTruthy();
	});
	it("keeps views in their workspace and confirms deletion", async () => {
		const { rerender } = await renderBoard();
		filterPanel();
		fireEvent.change(screen.getByLabelText("View name"), {
			target: { value: "Daily review" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save view" }));
		workspace.id = 8;
		await act(async () => rerender(view()));
		filterPanel();
		expect(screen.queryByText("Daily review")).toBeNull();
		workspace.id = 7;
		await act(async () => rerender(view()));
		filterPanel();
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

		chooseLabel("Bug");

		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.queryByText("Write docs")).toBeNull();
		expect(screen.queryByText("Polish header")).toBeNull();
		expect(screen.getByText("WIP over in 1 column")).toBeTruthy();
	});

	it("starts a switched workspace without the previous filters", async () => {
		const { rerender } = await renderBoard();
		chooseLabel("Bug");
		expect(screen.queryByText("Write docs")).toBeNull();

		workspace.id = 8;
		await act(async () => {
			rerender(view());
		});

		expect(screen.getByText("Write docs")).toBeTruthy();
		const labels = within(filterPanel()).getByRole("group", { name: "Label" });
		expect(
			within(labels)
				.getAllByRole("button")
				.some((chip) => chip.getAttribute("aria-pressed") === "true"),
		).toBe(false);
	});

	it("says no cards match, then Clear all brings every card back", async () => {
		await renderBoard();
		chooseLabel("Docs");

		expect(screen.getByText("No cards match these filters.")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Ready" })).toBeTruthy();
		expect(screen.getAllByText("No matching cards")).toHaveLength(2);

		fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
		expect(document.activeElement).toBe(
			screen.getByRole("button", { name: "Filters" }),
		);

		expect(screen.queryByText("No cards match these filters.")).toBeNull();
		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.getByText("Write docs")).toBeTruthy();
		expect(screen.getByText("Polish header")).toBeTruthy();
	});

	it("removes one filter from its badge and keeps the others", async () => {
		await renderBoard();
		chooseLabel("Bug");
		fireEvent.click(
			within(filterPanel()).getByRole("button", { name: "Due this week" }),
		);
		expect(screen.queryByText("Fix login")).toBeNull();

		fireEvent.click(
			screen.getByRole("button", { name: "Remove filter Due this week" }),
		);

		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.queryByText("Write docs")).toBeNull();
	});

	it("keeps the empty board message apart from a no-match one", async () => {
		await renderBoard([column(1, "Ready", []), column(2, "Doing", [])]);
		// No column is over its WIP limit, so the toolbar shows no status chip.
		expect(screen.queryByText(/Flow healthy|WIP over/)).toBeNull();
		chooseLabel("Bug");

		expect(screen.queryByText("No cards match these filters.")).toBeNull();
		expect(screen.getAllByText("Nothing here yet.")).toHaveLength(2);
	});

	it("keeps the filter when switching to List, and List shows only matches", async () => {
		const { rerender } = await renderBoard();
		chooseLabel("Bug");

		workspace.viewMode = "list";
		await act(async () => {
			rerender(view());
		});

		expect(screen.getByTestId("list-view")).toBeTruthy();
		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.queryByText("Write docs")).toBeNull();
		expect(screen.queryByText("Polish header")).toBeNull();
		// Doing has no Bug card, so it says no match rather than empty.
		expect(screen.getByText("No matching cards")).toBeTruthy();
		expect(
			screen.getByRole("button", { name: "Filters, 1 active" }),
		).toBeTruthy();
		// The catalog still loads here, so the label chips are offered.
		expect(
			within(
				within(filterPanel()).getByRole("group", { name: "Label" }),
			).getByRole("button", { name: "Bug" }),
		).toBeTruthy();

		workspace.viewMode = "board";
		await act(async () => {
			rerender(view());
		});
		expect(screen.queryByText("Write docs")).toBeNull();
	});

	it("says no cards match in List too", async () => {
		workspace.viewMode = "list";
		await renderBoard();
		chooseLabel("Docs");

		expect(screen.getByText("No cards match these filters.")).toBeTruthy();
		expect(screen.getAllByText("No matching cards")).toHaveLength(2);
	});

	it("hides non-matching cards in Timeline", async () => {
		workspace.viewMode = "timeline";
		await renderBoard();
		expect(screen.getByText("Write docs")).toBeTruthy();

		chooseLabel("Bug");

		expect(screen.getByText("Fix login")).toBeTruthy();
		expect(screen.queryByText("Write docs")).toBeNull();
		expect(screen.queryByText("Polish header")).toBeNull();
	});
});
