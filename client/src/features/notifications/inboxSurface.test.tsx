// Shared inbox pieces that a second surface (the bell popover) relies on:
// opaque unread rows, prefixable tab ids and an always-visible back button.

import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import InboxDetailPane from "./InboxDetailPane";
import { InboxFilterTabs, inboxTabId } from "./InboxFilterTabs";
import InboxNotificationItem from "./InboxNotificationItem";
import type { AppNotification } from "./notificationTypes";

vi.mock("../board", async (importOriginal) => ({
	...(await importOriginal<typeof import("../board")>()),
	useBoard: () => ({ refreshTick: 0 }),
}));

const unreadAssignment: AppNotification = {
	id: 1,
	type: "card_assigned",
	title: "Bob assigned 'Fix bug' to you",
	body: null,
	cardId: 42,
	boardId: 1,
	actorId: null,
	readAt: null,
	sourceDeleted: false,
	createdAt: "2026-06-29T10:00:00Z",
};

afterEach(cleanup);

describe("inbox surface", () => {
	it("opaque.row: unread row uses an opaque primary wash", () => {
		const { container } = render(
			<ul>
				<InboxNotificationItem
					notification={{ ...unreadAssignment, body: "Preview of the comment" }}
					onClick={vi.fn()}
				/>
			</ul>,
		);

		const { classList } = screen.getByRole("button");
		expect(classList.contains("bg-primary-100")).toBe(true);
		expect(classList.contains("hover:bg-primary-200")).toBe(true);
		expect(classList.contains("bg-primary-100/40")).toBe(false);
		expect(classList.contains("hover:bg-primary-100/70")).toBe(false);

		const time = container.querySelector("time");
		const body = screen.getByText("Preview of the comment");
		expect(time?.className).toContain("text-neutral-700");
		expect(time?.className).not.toContain("text-neutral-600");
		expect(body.className).toContain("text-neutral-700");
		expect(body.className).not.toContain("text-neutral-600");
	});

	it("tab.prefix: a prefix keeps two tablists' ids apart", () => {
		const tabs = (idPrefix?: string) => (
			<InboxFilterTabs
				filter="all"
				onChange={vi.fn()}
				allCount={1}
				unreadCount={1}
				mentionCount={0}
				panelId="panel"
				idPrefix={idPrefix}
			/>
		);
		const semuaId = (container: HTMLElement) =>
			within(container).getByRole("tab", { name: /Semua/ }).id;

		const page = render(tabs());
		const bell = render(tabs("bell"));

		expect(semuaId(page.container)).toBe("inbox-tab-all");
		expect(semuaId(bell.container)).toBe("bell-tab-all");
		expect(semuaId(page.container)).not.toBe(semuaId(bell.container));
		expect(inboxTabId("all")).toBe("inbox-tab-all");
		expect(inboxTabId("all", "bell")).toBe("bell-tab-all");
	});

	it("tabs.default keeps the wrapping inbox track", () => {
		render(
			<InboxFilterTabs
				filter="all"
				onChange={vi.fn()}
				allCount={0}
				unreadCount={0}
				mentionCount={0}
				panelId="panel"
			/>,
		);

		const tablist = screen.getByRole("tablist");
		expect(tablist.classList.contains("flex-wrap")).toBe(true);
		expect(tablist.classList.contains("flex-nowrap")).toBe(false);
		expect(screen.getByRole("tab", { name: /Semua/ }).className).toContain(
			"sm:px-3",
		);
	});

	it("tabs.singleLine stays on one row without viewport padding", () => {
		render(
			<InboxFilterTabs
				filter="unread"
				onChange={vi.fn()}
				allCount={0}
				unreadCount={0}
				mentionCount={0}
				panelId="panel"
				singleLine
			/>,
		);

		const tablist = screen.getByRole("tablist");
		expect(tablist.classList.contains("w-full")).toBe(false);
		expect(tablist.classList.contains("max-w-full")).toBe(true);
		expect(tablist.classList.contains("flex-nowrap")).toBe(true);
		expect(tablist.classList.contains("flex-wrap")).toBe(false);
		for (const tab of screen.getAllByRole("tab")) {
			expect(tab.className).toContain("whitespace-nowrap");
			expect(tab.className).not.toContain("sm:px-3");
		}
	});

	it("uses roving focus with arrow keys, Home and End", () => {
		let filter: "all" | "unread" | "mentions" = "all";
		const onChange = vi.fn((next: typeof filter) => {
			filter = next;
			view.rerender(
				<InboxFilterTabs
					filter={filter}
					onChange={onChange}
					allCount={2}
					unreadCount={1}
					mentionCount={0}
					panelId="panel"
				/>,
			);
		});
		const view = render(
			<InboxFilterTabs
				filter={filter}
				onChange={onChange}
				allCount={2}
				unreadCount={1}
				mentionCount={0}
				panelId="panel"
			/>,
		);
		const all = screen.getByRole("tab", { name: /Semua/ });
		const unread = screen.getByRole("tab", { name: /Belum dibaca/ });
		expect(all.tabIndex).toBe(0);
		expect(unread.tabIndex).toBe(-1);

		all.focus();
		fireEvent.keyDown(all, { key: "ArrowRight" });
		expect(onChange).toHaveBeenLastCalledWith("unread");
		expect(document.activeElement).toBe(unread);
		fireEvent.keyDown(unread, { key: "Home" });
		expect(onChange).toHaveBeenLastCalledWith("all");
		expect(document.activeElement).toBe(all);
		const mentions = screen.getByRole("tab", { name: /Sebutan/ });
		fireEvent.keyDown(all, { key: "End" });
		expect(onChange).toHaveBeenLastCalledWith("mentions");
		expect(document.activeElement).toBe(mentions);
		fireEvent.keyDown(mentions, { key: "ArrowLeft" });
		expect(onChange).toHaveBeenLastCalledWith("unread");
		expect(document.activeElement).toBe(unread);
	});

	it("links each tab to the list panel both ways", () => {
		const onChange = vi.fn();
		const { rerender } = render(
			<>
				<InboxFilterTabs
					filter="all"
					onChange={onChange}
					allCount={2}
					unreadCount={1}
					mentionCount={0}
					panelId="panel"
				/>
				<div role="tabpanel" id="panel" aria-labelledby="inbox-tab-all" />
			</>,
		);
		const panel = screen.getByRole("tabpanel");
		const all = screen.getByRole("tab", { name: /Semua/ });
		expect(all.getAttribute("aria-controls")).toBe(panel.id);
		expect(panel.getAttribute("aria-labelledby")).toBe(all.id);
		fireEvent.click(screen.getByRole("tab", { name: /Belum dibaca/ }));
		expect(onChange).toHaveBeenCalledWith("unread");
		rerender(
			<>
				<InboxFilterTabs
					filter="unread"
					onChange={onChange}
					allCount={2}
					unreadCount={1}
					mentionCount={0}
					panelId="panel"
				/>
				<div role="tabpanel" id="panel" aria-labelledby="inbox-tab-unread" />
			</>,
		);
		expect(panel.getAttribute("aria-labelledby")).toBe(
			screen.getByRole("tab", { name: /Belum dibaca/ }).id,
		);
	});

	it("show.back: Kembali stays visible only when showBack is set", () => {
		const pane = (showBack?: boolean) => (
			<InboxDetailPane
				notification={unreadAssignment}
				onBack={vi.fn()}
				onOpenCard={vi.fn()}
				showBack={showBack}
			/>
		);
		const backClasses = (container: HTMLElement) =>
			within(container).getByRole("button", { name: "Kembali" }).classList;

		const popover = render(pane(true));
		const page = render(pane());

		expect(backClasses(popover.container).contains("md:hidden")).toBe(false);
		expect(backClasses(page.container).contains("md:hidden")).toBe(true);
	});
	it("status.desc: rows describe read state and update when read (#253)", () => {
		const description = () =>
			(screen.getByRole("button").getAttribute("aria-describedby") ?? "")
				.split(/\s+/)
				.map((id) => document.getElementById(id)?.textContent ?? "")
				.join(" ");
		const row = (readAt: string | null) => (
			<ul>
				<InboxNotificationItem
					notification={{ ...unreadAssignment, readAt }}
					onClick={vi.fn()}
				/>
			</ul>
		);
		const { rerender } = render(row(null));
		expect(description()).toContain("Belum dibaca");
		expect(description()).toContain("Penugasan");

		rerender(row("2026-06-29T11:00:00Z"));
		expect(description()).toContain("Dibaca");
		expect(description()).not.toContain("Belum dibaca");
	});

	it("heading.focus: detail heading shows a keyboard focus ring (#253)", () => {
		render(
			<InboxDetailPane
				notification={unreadAssignment}
				onBack={vi.fn()}
				onOpenCard={vi.fn()}
			/>,
		);
		const heading = screen.getByRole("heading", { level: 2 });
		expect(heading.className).toContain("focus-visible:outline-2");
		expect(heading.className).not.toContain("outline-none");
	});
});
