import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { MessageThreadRow } from "./MessageThreadRow";
import type { MessageThread } from "./messagesTypes";

const makeThread = (
	author: MessageThread["lastComment"]["author"],
	key: string | null = "TASK-1",
): MessageThread => ({
	cardId: 1,
	key,
	title: "A task",
	status: null,
	commentCount: 2,
	unread: true,
	mentioned: false,
	lastComment: {
		id: 3,
		excerpt: "A comment",
		createdAt: "2026-12-01T00:00:00Z",
		author,
	},
});
function renderRow(thread: MessageThread) {
	return render(
		<MemoryRouter>
			<ul>
				<MessageThreadRow thread={thread} selected />
			</ul>
		</MemoryRouter>,
	);
}

describe("MessageThreadRow", () => {
	it("shows Former member when the author is null", () => {
		renderRow(makeThread(null));
		expect(screen.getByText("Former member")).toBeTruthy();
	});
	it("falls back from an empty display name to username", () => {
		renderRow(makeThread({ id: 1, displayName: "", username: "sam" }));
		expect(screen.getByText("sam")).toBeTruthy();
	});
	it("shows Unknown when both author names are empty", () => {
		renderRow(makeThread({ id: 1, displayName: "", username: "" }));
		expect(screen.getByText("Unknown")).toBeTruthy();
	});
	it("renders no key chip when key is null", () => {
		const { container } = renderRow(makeThread(null, null));
		expect(container.querySelector("[class*='bg-cat-sky-200']")).toBeNull();
	});
	it("renders the unread dot with accessible text and semantic date", () => {
		renderRow(makeThread(null));
		expect(screen.getAllByText("Unread")[0].className).toContain("sr-only");
		expect(
			screen.getAllByRole("link").at(-1)?.getAttribute("aria-current"),
		).toBe("page");
		expect(screen.getAllByText("A task").length).toBeGreaterThan(0);
	});
});
