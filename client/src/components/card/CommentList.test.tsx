// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Comment, User } from "../../types";

const mockComments: Comment[] = [
	{
		id: 1,
		authorId: 1,
		authorName: "Alice",
		content: "First comment",
		createdAt: new Date(Date.now() - 3600_000).toISOString(),
		updatedAt: new Date(Date.now() - 3600_000).toISOString(),
	},
	{
		id: 2,
		authorId: 2,
		authorName: "Bob",
		content: "Second comment",
		createdAt: new Date(Date.now() - 1800_000).toISOString(),
		updatedAt: new Date(Date.now() - 600_000).toISOString(),
	},
];

const currentUser: User = {
	id: 1,
	username: "alice",
	displayName: "Alice",
	emailVerified: true,
	needsUsername: false,
};

const mockGet = vi.fn().mockResolvedValue(mockComments);
const mockCreate = vi.fn().mockResolvedValue(mockComments[0]);
const mockUpdate = vi.fn().mockResolvedValue(mockComments[0]);
const mockDelete = vi.fn().mockResolvedValue(undefined);

vi.mock("../../api", () => ({
	api: {
		getCardComments: (...a: unknown[]) => mockGet(...a),
		createCardComment: (...a: unknown[]) => mockCreate(...a),
		updateCardComment: (...a: unknown[]) => mockUpdate(...a),
		deleteCardComment: (...a: unknown[]) => mockDelete(...a),
	},
}));

// Mock formatRelativeTime
vi.mock("../../types", async (importOriginal) => {
	const actual: Record<string, unknown> = await importOriginal();
	return {
		...actual,
		formatRelativeTime: () => "1h ago",
	};
});

import { CommentList } from "./CommentList";

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

describe("CommentList", () => {
	it("renders loading state initially", () => {
		mockGet.mockReturnValueOnce(new Promise(() => {})); // never resolves
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		expect(screen.getByText("Loading comments...")).toBeTruthy();
	});

	it("renders comments after loading", async () => {
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("First comment")).toBeTruthy();
		});
		expect(screen.getByText("Second comment")).toBeTruthy();
		expect(screen.getByText("Alice")).toBeTruthy();
		expect(screen.getByText("Bob")).toBeTruthy();
	});

	it("renders empty state when no comments", async () => {
		mockGet.mockResolvedValueOnce([]);
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("No comments yet.")).toBeTruthy();
		});
	});

	it("shows edited indicator when updatedAt differs from createdAt", async () => {
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("Second comment")).toBeTruthy();
		});
		// Bob's comment (id: 2) has different createdAt/updatedAt
		expect(screen.getByText("(edited)")).toBeTruthy();
	});

	it("submits a new comment", async () => {
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("First comment")).toBeTruthy();
		});

		const textarea = screen.getByLabelText("Comment text");
		fireEvent.change(textarea, { target: { value: "New comment" } });
		fireEvent.click(screen.getByLabelText("Submit comment"));

		await waitFor(() => {
			expect(mockCreate).toHaveBeenCalledWith(1, 1, { content: "New comment" });
		});
	});

	it("shows edit button only for author's comments", async () => {
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("First comment")).toBeTruthy();
		});
		// Alice (currentUser) is author of comment 1, not comment 2
		const editButtons = screen.getAllByLabelText("Edit comment");
		expect(editButtons).toHaveLength(1);
	});

	it("shows delete confirmation dialog", async () => {
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("First comment")).toBeTruthy();
		});

		fireEvent.click(screen.getByLabelText("Delete comment"));
		expect(screen.getByText("Delete?")).toBeTruthy();
		expect(screen.getByText("Yes")).toBeTruthy();
		expect(screen.getByText("No")).toBeTruthy();
	});

	it("deletes comment on confirmation", async () => {
		render(
			<CommentList workspaceId={1} cardId={1} currentUser={currentUser} />,
		);
		await waitFor(() => {
			expect(screen.getByText("First comment")).toBeTruthy();
		});

		fireEvent.click(screen.getByLabelText("Delete comment"));
		fireEvent.click(screen.getByText("Yes"));

		await waitFor(() => {
			expect(mockDelete).toHaveBeenCalledWith(1, 1, 1);
		});
	});
});
