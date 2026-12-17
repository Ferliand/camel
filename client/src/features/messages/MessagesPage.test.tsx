import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessagesPage } from "./MessagesPage";

const useThreads = vi.fn();
const threadPane = vi.fn((_props: unknown) => (
	<div data-testid="thread-pane" />
));
vi.mock("../board", () => ({
	useBoard: () => ({
		subscribeCardEvents: () => () => {},
		connectionRevision: 0,
	}),
}));
vi.mock("../notifications", () => ({
	useNotificationsContext: () => ({ subscribeCreated: () => () => {} }),
}));
vi.mock("./useThreadLiveUpdates", () => ({ useThreadLiveUpdates: vi.fn() }));
vi.mock("./ThreadPane", () => ({
	ThreadPane: (props: unknown) => threadPane(props),
}));
vi.mock("./useThreads", () => ({
	useThreads: (...args: unknown[]) => useThreads(...args),
}));
vi.mock("../../shared/WorkspaceContext", () => ({
	useWorkspace: () => ({ activeWorkspaceId: 1 }),
}));
const emptyState = () => ({
	threads: [],
	loading: false,
	error: false,
	loadingMore: false,
	loadMoreError: false,
	hasMore: false,
	retry: vi.fn(),
	loadMore: vi.fn(),
});
function mount(path = "/messages") {
	return render(
		<MemoryRouter initialEntries={[path]}>
			<Routes>
				<Route path="/messages/:cardId?" element={<MessagesPage />} />
			</Routes>
		</MemoryRouter>,
	);
}

afterEach(cleanup);
beforeEach(() => {
	useThreads.mockReset();
	threadPane.mockClear();
});
describe("MessagesPage", () => {
	it("renders the selected conversation pane and keeps the placeholder without a param", () => {
		useThreads.mockReturnValue(emptyState());
		const view = mount("/messages/7");
		expect(screen.getByTestId("thread-pane")).toBeTruthy();
		expect(threadPane).toHaveBeenCalledWith(
			expect.objectContaining({ cardId: 7 }),
		);
		view.unmount();
		threadPane.mockClear();
		mount("/messages");
		expect(screen.getByText("Select a conversation")).toBeTruthy();
		expect(threadPane).not.toHaveBeenCalled();
	});
	it("marks the selected row as the current page", () => {
		useThreads.mockReturnValue({
			...emptyState(),
			threads: [
				{
					cardId: 7,
					key: "T-7",
					title: "Seven",
					status: null,
					commentCount: 1,
					unread: false,
					mentioned: false,
					lastComment: {
						id: 1,
						excerpt: "Hi",
						createdAt: "2026-12-01",
						author: null,
					},
				},
			],
		});
		mount("/messages/7");
		expect(
			screen.getByRole("link", { name: /Seven/ }).getAttribute("aria-current"),
		).toBe("page");
	});
	it("shows the loading skeleton", () => {
		useThreads.mockReturnValue({ ...emptyState(), loading: true });
		mount();
		expect(screen.getByRole("status").textContent).toContain(
			"Loading conversations…",
		);
		expect(
			screen.getByRole("status").querySelectorAll(".animate-pulse"),
		).toHaveLength(4);
	});
	it("shows the first-page error and empty state", () => {
		useThreads.mockReturnValue({ ...emptyState(), error: true });
		const { rerender } = mount();
		expect(screen.getByRole("alert").textContent).toContain(
			"Couldn't load conversations.",
		);
		useThreads.mockReturnValue(emptyState());
		rerender(
			<MemoryRouter>
				<MessagesPage />
			</MemoryRouter>,
		);
		expect(screen.getByText("No conversations yet.")).toBeTruthy();
	});
	it.each([
		["Mentions", "No mentions yet."],
		["Unread", "You're all caught up."],
	] as const)("shows %s empty copy and filters the list", (tab, copy) => {
		useThreads.mockReturnValue(emptyState());
		mount();
		fireEvent.click(screen.getAllByRole("tab", { name: tab })[0]!);
		expect(screen.getByText(copy)).toBeTruthy();
		expect(useThreads).toHaveBeenLastCalledWith(1, tab.toLowerCase());
	});
	it("shows Load more only when more pages exist and reports failure", async () => {
		const state = { ...emptyState(), hasMore: true, loadMoreError: true };
		useThreads.mockReturnValue(state);
		mount();
		expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
		expect(screen.getByRole("alert").textContent).toBe(
			"Couldn't load more conversations. Try again.",
		);
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		await waitFor(() => expect(state.loadMore).toHaveBeenCalled());
	});
});
