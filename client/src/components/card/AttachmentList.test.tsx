import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardAttachment } from "../../types";
import { AttachmentList } from "./AttachmentList";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const baseAttachment: CardAttachment = {
	id: 1,
	filename: "doc.pdf",
	mimeType: "application/pdf",
	size: 1024,
	uploadedBy: 1,
	createdAt: "2024-01-01T00:00:00Z",
};

describe("AttachmentList", () => {
	it("renders empty state", () => {
		const { unmount } = render(
			<AttachmentList
				attachments={[]}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		expect(screen.queryByText("No attachments yet.")).toBeTruthy();
		unmount();
	});

	it("renders file with name and formatted size", () => {
		const { unmount } = render(
			<AttachmentList
				attachments={[baseAttachment]}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		expect(screen.queryByText("doc.pdf")).toBeTruthy();
		expect(screen.queryByText("1.0 KB")).toBeTruthy();
		unmount();
	});

	it("shows delete button for owner", () => {
		const { unmount } = render(
			<AttachmentList
				attachments={[baseAttachment]}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		expect(screen.queryByRole("button", { name: /delete doc\.pdf/i })).toBeTruthy();
		unmount();
	});

	it("hides delete button for non-owner", () => {
		const { unmount } = render(
			<AttachmentList
				attachments={[baseAttachment]}
				workspaceId={1}
				cardId={1}
				currentUserId={2}
				onDeleted={vi.fn()}
			/>,
		);
		expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
		unmount();
	});

	it("formats MB size", () => {
		const largeAttachment = { ...baseAttachment, size: 5 * 1024 * 1024 };
		const { unmount } = render(
			<AttachmentList
				attachments={[largeAttachment]}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		expect(screen.queryByText("5.0 MB")).toBeTruthy();
		unmount();
	});

	it("shows image icon for image mime types", () => {
		const imageAttachment = { ...baseAttachment, mimeType: "image/png" };
		const { container, unmount } = render(
			<AttachmentList
				attachments={[imageAttachment]}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		const svgIcons = container.querySelectorAll("svg");
		expect(svgIcons.length).toBeGreaterThanOrEqual(1);
		unmount();
	});

	it("calls confirm on delete", () => {
		const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
		const { unmount } = render(
			<AttachmentList
				attachments={[baseAttachment]}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		const deleteBtn = screen.getByRole("button", { name: /delete doc\.pdf/i });
		deleteBtn.click();
		expect(confirmSpy).toHaveBeenCalled();
		unmount();
	});

	it("renders multiple attachments", () => {
		const attachments = [
			baseAttachment,
			{ ...baseAttachment, id: 2, filename: "image.png", mimeType: "image/png" },
			{ ...baseAttachment, id: 3, filename: "data.csv", mimeType: "text/csv" },
		];
		const { unmount } = render(
			<AttachmentList
				attachments={attachments}
				workspaceId={1}
				cardId={1}
				currentUserId={1}
				onDeleted={vi.fn()}
			/>,
		);
		expect(screen.queryByText("doc.pdf")).toBeTruthy();
		expect(screen.queryByText("image.png")).toBeTruthy();
		expect(screen.queryByText("data.csv")).toBeTruthy();
		unmount();
	});
});
