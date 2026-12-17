import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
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
function RouteControls() {
	const navigate = useNavigate();
	return <button onClick={() => navigate("/messages/7")}>Open route</button>;
}

const row = (cardId: number, title: string, unread: boolean) => ({
	cardId,
	key: null,
	title,
	status: null,
	commentCount: 1,
	unread,
	mentioned: false,
	lastComment: {
		id: cardId,
		excerpt: "Hi",
		createdAt: "2026-12-01",
		author: null,
	},
});
const withThreads = (threads: ReturnType<typeof row>[], hasMore = false) =>
	useThreads.mockReturnValue({ ...emptyState(), threads, hasMore });
function NavigateControls() {
	const navigate = useNavigate();
	return (
		<>
			{["/messages", "/messages/7", "/messages/8"].map((to) => (
				<button key={to} onClick={() => navigate(to)}>
					Go {to}
				</button>
			))}
		</>
	);
}
function unreadTab() {
	const page = () => (
		<MemoryRouter initialEntries={["/messages"]}>
			<main>
				<Routes>
					<Route
						path="/messages/:cardId?"
						element={
							<>
								<NavigateControls />
								<MessagesPage />
							</>
						}
					/>
				</Routes>
			</main>
		</MemoryRouter>
	);
	const view = render(page());
	fireEvent.click(screen.getByRole("tab", { name: "Unread" }));
	return {
		go: (to: string) =>
			fireEvent.click(screen.getByRole("button", { name: `Go ${to}` })),
		update: () => view.rerender(page()),
	};
}

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});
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
	it("shows mobile list/detail classes and Back link", () => {
		useThreads.mockReturnValue(emptyState());
		const detail = mount("/messages/7");
		expect(document.querySelector("section")?.className).toContain(
			"hidden md:block",
		);
		const pane = screen.getByTestId("thread-pane").parentElement!;
		expect(pane.className).toContain("w-full");
		expect(pane.className).toContain("md:sticky");
		expect(
			screen.getByRole("link", { name: "Back" }).getAttribute("href"),
		).toBe("/messages");
		detail.unmount();
		const list = mount();
		expect(document.querySelector("section")?.className).not.toContain(
			"hidden md:block",
		);
		const placeholder = screen.getByText("Select a conversation")
			.parentElement!;
		expect(placeholder.className).toContain("hidden");
		expect(placeholder.className).toContain("md:sticky");
		list.unmount();
	});
	it("shows a focus-visible outline on the conversation pane", () => {
		useThreads.mockReturnValue(emptyState());
		mount("/messages/7");
		const pane = screen.getByTestId("thread-pane").parentElement!;
		expect(pane.getAttribute("tabIndex")).toBe("-1");
		expect(pane.classList.contains("focus-visible:outline-2")).toBe(true);
		expect(pane.classList.contains("focus-visible:outline-offset-2")).toBe(
			true,
		);
		expect(pane.classList.contains("focus-visible:outline-focus")).toBe(true);
		expect(pane.classList.contains("outline-none")).toBe(false);
	});
	it("moves mobile scroll and focus into detail and restores them on back", () => {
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
		vi.stubGlobal(
			"matchMedia",
			vi.fn(() => ({ matches: false })),
		);
		const { container } = render(
			<MemoryRouter initialEntries={["/messages"]}>
				<main>
					<Routes>
						<Route
							path="/messages/:cardId?"
							element={
								<>
									<RouteControls />
									<MessagesPage />
								</>
							}
						/>
					</Routes>
				</main>
			</MemoryRouter>,
		);
		const main = container.querySelector("main")!;
		let storedScrollTop = 246;
		Object.defineProperty(main, "scrollTop", {
			configurable: true,
			get: () =>
				container.querySelector("section")?.classList.contains("hidden")
					? 0
					: storedScrollTop,
			set: (value: number) => {
				storedScrollTop = value;
			},
		});
		fireEvent.click(screen.getByRole("link", { name: /Seven/ }));
		expect(main.scrollTop).toBe(0);
		expect(document.activeElement).toBe(
			screen.getByTestId("thread-pane").parentElement,
		);
		fireEvent.click(screen.getByRole("link", { name: "Back" }));
		expect(main.scrollTop).toBe(246);
		expect(document.activeElement).toBe(
			screen.getByRole("link", { name: /Seven/ }),
		);
		vi.unstubAllGlobals();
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
	describe("Unread tab", () => {
		const link = (name: string) =>
			screen.queryByRole("link", { name: new RegExp(name) });

		it("hides a read conversation that is not open, but All keeps it", () => {
			withThreads([row(7, "Seven", false), row(8, "Eight", true)]);
			unreadTab();
			expect(link("Seven")).toBeNull();
			expect(link("Eight")).not.toBeNull();
			fireEvent.click(screen.getByRole("tab", { name: "All" }));
			expect(link("Seven")).not.toBeNull();
		});
		it("keeps the open conversation listed until another one is selected", () => {
			withThreads([row(7, "Seven", true), row(8, "Eight", true)]);
			const { go, update } = unreadTab();
			go("/messages/7");
			withThreads([row(7, "Seven", false), row(8, "Eight", true)]);
			update();
			expect(link("Seven")).not.toBeNull();
			go("/messages/8");
			expect(link("Seven")).toBeNull();
			expect(screen.getByTestId("thread-pane")).toBeTruthy();
		});
		it("shows the caught-up copy after leaving the last unread conversation", () => {
			withThreads([row(7, "Seven", true)]);
			const { go, update } = unreadTab();
			go("/messages/7");
			withThreads([row(7, "Seven", false)]);
			update();
			expect(screen.queryByText("You're all caught up.")).toBeNull();
			go("/messages");
			expect(screen.getByText("You're all caught up.")).toBeTruthy();
		});
		it("does not claim to be caught up while more pages exist", () => {
			withThreads([row(7, "Seven", false)], true);
			unreadTab();
			expect(link("Seven")).toBeNull();
			expect(screen.queryByText("You're all caught up.")).toBeNull();
			expect(screen.getByRole("button", { name: "Load more" })).toBeTruthy();
		});
		it("focuses the Unread tab on mobile Back when the row left the list", () => {
			vi.stubGlobal(
				"matchMedia",
				vi.fn(() => ({ matches: false })),
			);
			withThreads([row(7, "Seven", true)]);
			const { go, update } = unreadTab();
			go("/messages/7");
			withThreads([row(7, "Seven", false)]);
			update();
			fireEvent.click(screen.getByRole("link", { name: "Back" }));
			expect(link("Seven")).toBeNull();
			expect(document.activeElement).toBe(
				screen.getByRole("tab", { name: "Unread" }),
			);
		});
		it("focuses the Unread tab on mobile when the row leaves after Back", () => {
			vi.stubGlobal(
				"matchMedia",
				vi.fn(() => ({ matches: false })),
			);
			withThreads([row(7, "Seven", true)]);
			const { go, update } = unreadTab();
			go("/messages/7");
			fireEvent.click(screen.getByRole("link", { name: "Back" }));
			expect(document.activeElement).toBe(link("Seven"));
			withThreads([row(7, "Seven", false)]);
			update();
			expect(link("Seven")).toBeNull();
			expect(document.activeElement).toBe(
				screen.getByRole("tab", { name: "Unread" }),
			);
		});
		it("does not take focus from another control when the restored row leaves", () => {
			vi.stubGlobal(
				"matchMedia",
				vi.fn(() => ({ matches: false })),
			);
			withThreads([row(7, "Seven", true)]);
			const { go, update } = unreadTab();
			go("/messages/7");
			fireEvent.click(screen.getByRole("link", { name: "Back" }));
			const other = screen.getByRole("button", { name: "Go /messages/8" });
			other.focus();
			withThreads([row(7, "Seven", false)]);
			update();
			expect(document.activeElement).toBe(other);
		});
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
