import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ProjectIconPicker from "./ProjectIconPicker";

afterEach(cleanup);

function renderPicker(value: string | null = null) {
	const props = {
		value,
		onSelect: vi.fn(),
		onRemove: vi.fn(),
		onClose: vi.fn(),
	};
	render(<ProjectIconPicker id="picker" {...props} />);
	return props;
}

function results() {
	return within(screen.getByRole("group", { name: "Icons" })).queryAllByRole(
		"button",
	);
}

describe("ProjectIconPicker", () => {
	it("filters icons by name as the user types and previews each result", async () => {
		renderPicker();
		fireEvent.change(screen.getByLabelText("Search icons"), {
			target: { value: "calendar" },
		});
		await waitFor(() => expect(results().length).toBeGreaterThan(1));
		for (const button of results()) {
			expect(button.getAttribute("aria-label")).toMatch(/calendar/);
		}
		await waitFor(
			() => {
				for (const button of results()) {
					expect(button.querySelector("svg[data-project-icon]")).not.toBeNull();
				}
			},
			{ timeout: 5000 },
		);
	});

	it("treats spaces in the query as hyphens", async () => {
		renderPicker();
		fireEvent.change(screen.getByLabelText("Search icons"), {
			target: { value: "Calendar Days" },
		});
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "calendar days" }),
			).toBeTruthy(),
		);
	});

	it("shows at most 48 results with a hint to keep typing", async () => {
		renderPicker();
		fireEvent.change(screen.getByLabelText("Search icons"), {
			target: { value: "a" },
		});
		await waitFor(() => expect(results()).toHaveLength(48));
		expect(screen.getByRole("status").textContent).toMatch(
			/Showing 48 of \d+ — keep typing to narrow/,
		);
	});

	it("says so when no icon matches", async () => {
		renderPicker();
		fireEvent.change(screen.getByLabelText("Search icons"), {
			target: { value: "zzzz-nothing" },
		});
		await waitFor(() =>
			expect(screen.getByRole("status").textContent).toBe(
				"No icons match “zzzz-nothing”",
			),
		);
		expect(results()).toHaveLength(0);
	});

	it("offers starter icons before the user types", () => {
		renderPicker();
		expect(results().length).toBeGreaterThan(0);
		expect(screen.getByRole("button", { name: "rocket" })).toBeTruthy();
	});

	it("selects a result on click and marks the current choice", async () => {
		const props = renderPicker("rocket");
		expect(
			screen
				.getByRole("button", { name: "rocket" })
				.getAttribute("aria-pressed"),
		).toBe("true");
		fireEvent.change(screen.getByLabelText("Search icons"), {
			target: { value: "calendar days" },
		});
		fireEvent.click(
			await screen.findByRole("button", { name: "calendar days" }),
		);
		expect(props.onSelect).toHaveBeenCalledWith("calendar-days");
	});

	it("picks the first result on Enter without submitting a surrounding form", async () => {
		const onSubmit = vi.fn((e: { preventDefault: () => void }) =>
			e.preventDefault(),
		);
		const onSelect = vi.fn();
		render(
			<form onSubmit={onSubmit}>
				<ProjectIconPicker
					id="picker"
					value={null}
					onSelect={onSelect}
					onRemove={vi.fn()}
					onClose={vi.fn()}
				/>
			</form>,
		);
		const input = screen.getByLabelText("Search icons");
		fireEvent.change(input, { target: { value: "calendar days" } });
		await screen.findByRole("button", { name: "calendar days" });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onSelect).toHaveBeenCalledWith("calendar-days");
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("moves focus from the search input to the first result on ArrowDown", () => {
		renderPicker();
		fireEvent.keyDown(screen.getByLabelText("Search icons"), {
			key: "ArrowDown",
		});
		expect(document.activeElement).toBe(results()[0]);
	});

	it("removes the icon only when one is chosen", () => {
		const props = renderPicker("rocket");
		fireEvent.click(screen.getByRole("button", { name: "Remove icon" }));
		expect(props.onRemove).toHaveBeenCalled();
		cleanup();
		renderPicker(null);
		expect(screen.queryByRole("button", { name: "Remove icon" })).toBeNull();
	});

	it("closes on Escape and marks the key as handled", () => {
		const props = renderPicker();
		const event = new KeyboardEvent("keydown", {
			key: "Escape",
			bubbles: true,
			cancelable: true,
		});
		screen.getByLabelText("Search icons").dispatchEvent(event);
		expect(props.onClose).toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(true);
	});
});
