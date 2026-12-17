import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CommentItem } from "./CommentItem";
import type { CardComment } from "./commentTypes";

const comment: CardComment = {
	id: 1,
	cardId: 7,
	body: "A threaded reply",
	author: { id: 3, username: "lee", displayName: "Lee" },
	attachments: [
		{
			id: 9,
			originalUrl: "/original.png",
			thumbnailUrl: "/thumb.png",
			downloadUrl: "/download.png",
			mimeType: "image/png",
			createdAt: "2026-12-16T00:00:00.000Z",
		},
	],
	createdAt: "2026-12-16T00:00:00.000Z",
};

describe("CommentItem thread variant", () => {
	it("shows a 32px author avatar and wraps body and images in a neutral bubble", () => {
		const { container } = render(
			<CommentItem comment={comment} variant="thread" />,
		);
		expect(screen.getByText("Lee")).toBeTruthy();
		expect(screen.getByText("A threaded reply")).toBeTruthy();
		expect(screen.getByRole("img", { name: "Image 1 from Lee" })).toBeTruthy();
		expect(container.querySelector('span[style*="width: 32px"]')).toBeTruthy();
		const bubble = screen.getByText("A threaded reply").parentElement;
		expect(bubble?.className).toContain("bg-neutral-100");
	});
});
