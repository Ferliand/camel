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

function view() {
	return (
		<MemoryRouter>
			<ToastProvider>
				<Fixture initial={board} />
			</ToastProvider>
		</MemoryRouter>
	);
}

async function renderBoard() {
	let result: ReturnType<typeof render> | undefined;
	await act(async () => {
		result = render(view());
	});
	return result!;
}

function chooseLabel(value: string) {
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
	vi.spyOn(api, "getWorkspaceMembers").mockResolvedValue({ members: [] });
	vi.spyOn(api, "listTrackerVocabularies").mockImplementation(
		async (_workspaceId, kind) => (kind === "label" ? [BUG] : []),
	);
	vi.spyOn(api, "listTrackerProjects").mockResolvedValue([]);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe("BoardPageSurface filters", () => {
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
		expect(
			(
				screen.getByRole("combobox", {
					name: "Filter by label",
				}) as HTMLSelectElement
			).value,
		).toBe("");
	});
});
