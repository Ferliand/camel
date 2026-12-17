import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MessageThread } from "./messagesTypes";

const {
	useThread,
	markCardAsRead,
	onRead,
	commentsSection,
	subscribeCardEvents,
	subscribeCreated,
	getMessageThread,
} = vi.hoisted(() => ({
	useThread: vi.fn(),
	markCardAsRead: vi.fn(),
	onRead: vi.fn(),
	commentsSection: vi.fn((_props: unknown) => <div data-testid="comments" />),
	subscribeCardEvents: vi.fn(),
	subscribeCreated: vi.fn(),
	getMessageThread: vi.fn(),
}));
vi.mock("./useThread", () => ({
	useThread: (...args: unknown[]) => useThread(...args),
}));
vi.mock("../comments", () => ({
	CommentsSection: (props: unknown) => commentsSection(props),
}));
vi.mock("../board", () => ({
	useBoard: () => ({ refreshTick: 3, subscribeCardEvents }),
}));
vi.mock("../notifications", () => ({
	useNotificationsContext: () => ({ markCardAsRead, subscribeCreated }),
}));
vi.mock("../../api", () => ({ api: { getMessageThread } }));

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
	subscribeCardEvents.mockReset().mockImplementation(() => vi.fn());
	subscribeCreated.mockReset().mockImplementation(() => vi.fn());
	getMessageThread.mockReset();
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
	it("refreshes comments for the open card without relying on the board tick", () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		mount();
		const listener = subscribeCardEvents.mock.calls[0][0];
		act(() => listener({ type: "comment.created", cardId: 7, workspaceId: 4 }));
		expect(commentsSection).toHaveBeenLastCalledWith({
			variant: "thread",
			cardId: 7,
			refreshTick: 4,
		});
	});
	it("ignores comments for another card", () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		mount();
		const listener = subscribeCardEvents.mock.calls[0][0];
		act(() => listener({ type: "comment.created", cardId: 8, workspaceId: 4 }));
		expect(commentsSection).toHaveBeenLastCalledWith({
			variant: "thread",
			cardId: 7,
			refreshTick: 3,
		});
	});
	it("marks read after the matching comment notification using the fresh thread", async () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		const freshThread = {
			...thread,
			lastComment: { ...thread.lastComment, id: 20 },
		};
		getMessageThread.mockResolvedValue({ thread: freshThread });
		mount();
		subscribeCardEvents.mock.calls[0][0]({
			type: "comment.created",
			cardId: 7,
			workspaceId: 4,
		});
		expect(getMessageThread).not.toHaveBeenCalled();
		subscribeCreated.mock.calls[0][0]({ cardId: 7, type: "commented" });
		await waitFor(() => expect(onRead).toHaveBeenCalledWith(7, 20));
		expect(getMessageThread).toHaveBeenCalledWith(4, 7);
		expect(markCardAsRead).toHaveBeenCalledWith(7);
	});
	it("ignores notifications for other cards and non-comment types", () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		mount();
		const listener = subscribeCreated.mock.calls[0][0];
		markCardAsRead.mockClear();
		listener({ cardId: 8, type: "commented" });
		listener({ cardId: 7, type: "assigned" });
		expect(getMessageThread).not.toHaveBeenCalled();
		expect(markCardAsRead).not.toHaveBeenCalled();
	});
	it("coalesces a notification burst into one active run and one trailing run", async () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		let resolveFetch!: (value: { thread: MessageThread }) => void;
		getMessageThread.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveFetch = resolve;
				}),
		);
		mount();
		const listener = subscribeCreated.mock.calls[0][0];
		listener({ cardId: 7, type: "commented" });
		listener({ cardId: 7, type: "replied" });
		listener({ cardId: 7, type: "mentioned" });
		expect(getMessageThread).toHaveBeenCalledOnce();
		resolveFetch({
			thread: { ...thread, lastComment: { ...thread.lastComment, id: 20 } },
		});
		await waitFor(() => expect(getMessageThread).toHaveBeenCalledTimes(2));
		resolveFetch({
			thread: { ...thread, lastComment: { ...thread.lastComment, id: 21 } },
		});
		await waitFor(() => expect(markCardAsRead).toHaveBeenCalledTimes(2));
	});
	it("does not call onRead after unmount during a notification run", async () => {
		useThread.mockReturnValue({ status: "ready", thread, retry: vi.fn() });
		let resolveFetch!: (value: { thread: MessageThread }) => void;
		getMessageThread.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveFetch = resolve;
				}),
		);
		const view = mount();
		await waitFor(() => expect(markCardAsRead).toHaveBeenCalledOnce());
		markCardAsRead.mockClear();
		onRead.mockClear();
		subscribeCreated.mock.calls[0][0]({ cardId: 7, type: "commented" });
		view.unmount();
		resolveFetch({ thread });
		await waitFor(() => expect(getMessageThread).toHaveBeenCalledOnce());
		expect(markCardAsRead).not.toHaveBeenCalled();
		expect(onRead).not.toHaveBeenCalled();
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
