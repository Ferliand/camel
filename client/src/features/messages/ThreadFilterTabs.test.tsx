import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreadFilterTabs } from "./ThreadFilterTabs";

describe("ThreadFilterTabs", () => {
	afterEach(cleanup);
	it("renders ordered tabs and selection", () => {
		const { container } = render(
			<>
				<ThreadFilterTabs filter="mentions" onChange={vi.fn()} />
				<div role="tabpanel" aria-labelledby="messages-tab-mentions" />
			</>,
		);
		const tabs = screen.getAllByRole("tab");
		expect(tabs.map((tab) => tab.textContent)).toEqual([
			"All",
			"Mentions",
			"Unread",
		]);
		expect(tabs[1]?.getAttribute("aria-selected")).toBe("true");
		expect(
			container
				.querySelector('[role="tabpanel"]')
				?.getAttribute("aria-labelledby"),
		).toBe("messages-tab-mentions");
	});
	it.each([
		["ArrowRight", "mentions", "unread"],
		["ArrowLeft", "mentions", "all"],
		["Home", "unread", "all"],
		["End", "all", "unread"],
	])("moves with %s", (key, current, expected) => {
		const onChange = vi.fn();
		render(
			<ThreadFilterTabs
				filter={current as "all" | "mentions" | "unread"}
				onChange={onChange}
			/>,
		);
		fireEvent.keyDown(screen.getByRole("tablist"), { key });
		expect(onChange).toHaveBeenCalledWith(expected);
	});
});
