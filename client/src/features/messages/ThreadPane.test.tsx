import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MessageThread } from "./messagesTypes";

const { useThread, markCardAsRead, onRead, commentsSection } = vi.hoisted(
	() => ({
		useThread: vi.fn(),
		markCardAsRead: vi.fn(),
		onRead: vi.fn(),
		commentsSection: vi.fn((_props: unknown) => <div data-testid="comments" />),
	}),
);
vi.mock("./useThread", () => ({
	useThread: (...args: unknown[]) => useThread(...args),
}));
vi.mock("../comments", () => ({
	CommentsSection: (props: unknown) => commentsSection(props),
}));
vi.mock("../board", () => ({ useBoard: () => ({ refreshTick: 3 }) }));
vi.mock("../notifications", () => ({
	useNotificationsContext: () => ({ markCardAsRead }),
}));

import { ThreadPane } from "./ThreadPane";

const thread: MessageThread = {
	cardId: 7,
	key: "TASK-7",
	title: "Write a release note",
	status: "In progress",
	commentCount: 1,
	unread: true,
	mentioned: false,
	lastComment: {
		id: 19,
		excerpt: "Ready",
		createdAt: "2026-12-16T00:00:00.000Z",
		author: { id: 2, username: "ada", displayName: "Ada" },
	},
};
function mount(cardId: number | null = 7) {
	return render(
		<MemoryRouter>
			<ThreadPane workspaceId={4} cardId={cardId} onRead={onRead} />
		</MemoryRouter>,
	);
}
beforeEach(() => {
	cleanup();
	useThread.mockReset();
	markCardAsRead.mockReset();
	onRead.mockReset();
	commentsSection.mockClear();
	markCardAsRead.mockResolvedValue(true);
});

describe("ThreadPane", () => {
	it("renders the task header, link, and comments", () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		mount();
		expect(
			screen.getByRole("heading", { name: thread.title, level: 2 }),
		).toBeTruthy();
		expect(screen.getByText("TASK-7")).toBeTruthy();
		expect(screen.getByText("In progress")).toBeTruthy();
		expect(
			screen.getByRole("link", { name: "Open task" }).getAttribute("href"),
		).toBe("/board/card/7");
		expect(screen.getByTestId("comments")).toBeTruthy();
		expect(commentsSection).toHaveBeenCalledWith({
			variant: "thread",
			cardId: 7,
			refreshTick: 3,
		});
	});
	it("shows loading, not-found, and error states", () => {
		useThread.mockReturnValue({
			status: "loading",
			thread: null,
			retry: vi.fn(),
		});
		const view = mount();
		expect(screen.getByRole("status").textContent).toBe(
			"Loading conversation…",
		);
		useThread.mockReturnValue({
			status: "not-found",
			thread: null,
			retry: vi.fn(),
		});
		view.rerender(
			<MemoryRouter>
				<ThreadPane workspaceId={4} cardId={7} onRead={onRead} />
			</MemoryRouter>,
		);
		expect(screen.getByText("This conversation isn't available.")).toBeTruthy();
		const retry = vi.fn();
		useThread.mockReturnValue({ status: "error", thread: null, retry });
		view.rerender(
			<MemoryRouter>
				<ThreadPane workspaceId={4} cardId={7} onRead={onRead} />
			</MemoryRouter>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"Couldn't load this conversation. Check your connection and try again.",
		);
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledOnce();
	});
	it("marks ready conversation read once and calls onRead only on success", async () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		mount();
		await waitFor(() => expect(onRead).toHaveBeenCalledWith(7, 19));
		expect(markCardAsRead).toHaveBeenCalledOnce();
		cleanup();
		onRead.mockClear();
		markCardAsRead.mockClear();
		useThread.mockReturnValue({
			status: "ready",
			thread: { ...thread, cardId: 8 },
			retry: vi.fn(),
		});
		markCardAsRead.mockResolvedValue(false);
		mount(8);
		await waitFor(() => expect(markCardAsRead).toHaveBeenCalledWith(8));
		expect(onRead).not.toHaveBeenCalled();
	});
	it("does not use a thread for a different card", () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		mount(8);
		expect(screen.getByRole("status").textContent).toBe(
			"Loading conversation…",
		);
		expect(commentsSection).not.toHaveBeenCalled();
		expect(markCardAsRead).not.toHaveBeenCalled();
	});
});
