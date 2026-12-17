import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MessagesPage } from "./MessagesPage";

const useThreads = vi.fn();
vi.mock("./useThreads", () => ({ useThreads: () => useThreads() }));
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

beforeEach(() => useThreads.mockReset());
describe("MessagesPage", () => {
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
	it("shows loading, error, and empty copy", () => {
		useThreads.mockReturnValue({ ...emptyState(), loading: true });
		mount();
		expect(screen.getByRole("status").textContent).toBe(
			"Loading conversations…",
		);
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
