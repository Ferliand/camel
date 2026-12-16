import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SegmentedControl } from "./SegmentedControl";

it("distinguishes the selected option and reports the next choice", () => {
	const onChange = vi.fn();
	const view = render(
		<SegmentedControl
			label="Range"
			options={[
				{ value: 1, label: "Day" },
				{ value: 7, label: "Week" },
			]}
			value={1}
			onChange={onChange}
		/>,
	);
	const selected = view.getByRole("button", { pressed: true });
	const other = view.getByRole("button", { pressed: false });
	expect(selected.classList.contains("bg-surface")).toBe(true);
	expect(other.classList.contains("text-muted")).toBe(true);
	fireEvent.click(other);
	expect(onChange).toHaveBeenCalledWith(7);
	view.unmount();
});
