import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import InboxDetailPane from "./InboxDetailPane";
import InboxNotificationItem from "./InboxNotificationItem";
import type { AppNotification } from "./notificationTypes";

const { listCardComments, createCardComment, getWorkspaceMembers, boardState } =
	vi.hoisted(() => ({
		listCardComments: vi.fn(),
		createCardComment: vi.fn(),
		getWorkspaceMembers: vi.fn(),
		boardState: { refreshTick: 0 },
	}));

vi.mock("../board", async (importOriginal) => ({
	...(await importOriginal<typeof import("../board")>()),
	useBoard: () => boardState,
}));
vi.mock("../../api", () => ({
	api: {
		listCardComments: (...args: unknown[]) => listCardComments(...args),
		createCardComment: (...args: unknown[]) => createCardComment(...args),
		getWorkspaceMembers: (...args: unknown[]) => getWorkspaceMembers(...args),
	},
}));
vi.mock("../../shared/WorkspaceContext", () => ({
	useWorkspace: () => ({ activeWorkspaceId: 3 }),
}));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
	boardState.refreshTick = 0;
});

const makeNotification = (
	overrides: Partial<AppNotification> & { id: number },
): AppNotification => ({
	type: "card_assigned",
	title: "Bob assigned 'Fix bug' to you",
	body: null,
	cardId: 42,
	boardId: 1,
	actorId: 7,
	readAt: null,
	sourceDeleted: false,
	createdAt: "2026-06-29T10:00:00Z",
	...overrides,
});
const threadComment = (id: number, body: string) => ({
	id,
	cardId: 42,
	body,
	author: { id: 9, username: "sinta", displayName: "Sinta" },
	attachments: [],
	createdAt: "2026-06-29T10:00:00Z",
});

function DetailHarness({ notification }: { notification: AppNotification }) {
	return (
		<>
			<div role="tabpanel">
				<InboxNotificationItem notification={notification} onClick={() => {}} />
			</div>
			<InboxDetailPane
				notification={notification}
				onBack={() => {}}
				onOpenCard={() => {}}
			/>
		</>
	);
}

describe("InboxDetailPane comment thread (#237)", () => {
	beforeEach(() => {
		listCardComments.mockReset();
		createCardComment.mockReset();
		getWorkspaceMembers.mockReset().mockResolvedValue({ members: [] });
	});

	it("shows the card's thread for a mention and posts a reply into it", async () => {
		listCardComments.mockResolvedValue({
			comments: [threadComment(1, "@ayu can you check this?")],
		});
		createCardComment.mockResolvedValue(threadComment(2, "On it"));
		const notification = makeNotification({
			id: 1,
			type: "mentioned",
			title: "Sinta mentioned you on 'Fix bug'",
			readAt: "2026-06-29T11:00:00Z",
		});
		render(<DetailHarness notification={notification} />);
		const detail = screen.getByTestId("inbox-detail");
		await within(detail).findByText("@ayu can you check this?");
		expect(listCardComments).toHaveBeenCalledWith(3, 42);

		fireEvent.change(within(detail).getByLabelText("Write a comment"), {
			target: { value: "On it" },
		});
		fireEvent.click(within(detail).getByRole("button", { name: "Comment" }));
		await within(detail).findByText("On it");
		expect(createCardComment).toHaveBeenCalledWith(3, 42, "On it");
	});

	it("refetches the thread when another notification on the same card opens", async () => {
		listCardComments
			.mockResolvedValueOnce({ comments: [threadComment(1, "first")] })
			.mockResolvedValueOnce({
				comments: [threadComment(1, "first"), threadComment(2, "second")],
			});
		const first = makeNotification({
			id: 1,
			type: "commented",
			title: "Sinta commented on 'Fix bug'",
			readAt: "2026-06-29T11:00:00Z",
		});
		const second = makeNotification({
			id: 2,
			type: "replied",
			title: "Sinta replied on 'Fix bug'",
			readAt: "2026-06-29T11:00:00Z",
		});
		const { rerender } = render(<DetailHarness notification={first} />);
		await within(screen.getByTestId("inbox-detail")).findByText("first");
		rerender(<DetailHarness notification={second} />);
		await within(screen.getByTestId("inbox-detail")).findByText("second");
		expect(listCardComments).toHaveBeenCalledTimes(2);
	});

	it("refetches the open thread when the workspace sees new activity", async () => {
		listCardComments
			.mockResolvedValueOnce({ comments: [threadComment(1, "first")] })
			.mockResolvedValueOnce({
				comments: [threadComment(1, "first"), threadComment(2, "a reply")],
			});
		const notification = makeNotification({
			id: 1,
			type: "mentioned",
			title: "Sinta mentioned you on 'Fix bug'",
			readAt: "2026-06-29T11:00:00Z",
		});
		const { rerender } = render(<DetailHarness notification={notification} />);
		await within(screen.getByTestId("inbox-detail")).findByText("first");
		boardState.refreshTick = 1;
		rerender(<DetailHarness notification={{ ...notification }} />);
		await within(screen.getByTestId("inbox-detail")).findByText("a reply");
		expect(listCardComments).toHaveBeenCalledTimes(2);
	});

	it("shows no thread for other notification types", () => {
		const notification = makeNotification({
			id: 1,
			readAt: "2026-06-29T11:00:00Z",
		});
		render(<DetailHarness notification={notification} />);
		expect(
			within(screen.getByTestId("inbox-detail")).queryByRole("region", {
				name: "Comments",
			}),
		).toBe(null);
		expect(listCardComments).not.toHaveBeenCalled();
	});

	it("shows no thread when the card is gone or missing", () => {
		const gone = makeNotification({
			id: 1,
			type: "replied",
			title: "Sinta replied on 'Old card'",
			sourceDeleted: true,
			readAt: "2026-06-29T11:00:00Z",
		});
		const { rerender } = render(<DetailHarness notification={gone} />);
		expect(
			within(screen.getByTestId("inbox-detail")).queryByRole("region", {
				name: "Comments",
			}),
		).toBe(null);
		const missing = makeNotification({
			id: 2,
			type: "mentioned",
			title: "Sinta mentioned you",
			cardId: null,
			readAt: "2026-06-29T11:00:00Z",
		});
		rerender(<DetailHarness notification={missing} />);
		expect(
			within(screen.getByTestId("inbox-detail")).queryByRole("region", {
				name: "Comments",
			}),
		).toBe(null);
		expect(listCardComments).not.toHaveBeenCalled();
	});
});
