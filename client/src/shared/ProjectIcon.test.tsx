import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectIcon } from "./ProjectIcon";
import { isProjectIconName } from "./ProjectIconGlyph";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe("isProjectIconName", () => {
	it("accepts Lucide names and rejects unknown or empty values", () => {
		expect(isProjectIconName("rocket")).toBe(true);
		expect(isProjectIconName("calendar-days")).toBe(true);
		expect(isProjectIconName("not-a-lucide-icon")).toBe(false);
		expect(isProjectIconName("")).toBe(false);
		expect(isProjectIconName(null)).toBe(false);
		expect(isProjectIconName(undefined)).toBe(false);
	});
});

describe("ProjectIcon", () => {
	it("renders the named Lucide icon once its module loads", async () => {
		const { container } = render(
			<ProjectIcon
				name="rocket"
				size={18}
				className="text-cat-sky-700"
				fallback={<span data-testid="fallback" />}
			/>,
		);
		await waitFor(
			() =>
				expect(
					container.querySelector('svg[data-project-icon="rocket"]'),
				).not.toBeNull(),
			{ timeout: 5000 },
		);
		const svg = container.querySelector('svg[data-project-icon="rocket"]');
		expect(svg?.getAttribute("aria-hidden")).toBe("true");
		expect(svg?.getAttribute("width")).toBe("18");
		expect(svg?.getAttribute("class")).toContain("text-cat-sky-700");
		expect(screen.queryByTestId("fallback")).toBeNull();
	});

	it.each([
		["null", null],
		["undefined", undefined],
		["an empty string", ""],
	])("renders the fallback synchronously for %s", (_label, name) => {
		const { container } = render(
			<ProjectIcon
				name={name}
				size={18}
				fallback={<span data-testid="fallback" />}
			/>,
		);
		expect(screen.getByTestId("fallback")).toBeTruthy();
		expect(container.querySelector("[data-project-icon]")).toBeNull();
	});

	it("renders the fallback for an unknown name without a Lucide error", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const { container } = render(
			<ProjectIcon
				name="not-a-lucide-icon"
				size={18}
				fallback={<span data-testid="fallback" />}
			/>,
		);
		expect(await screen.findByTestId("fallback")).toBeTruthy();
		expect(container.querySelector("[data-project-icon]")).toBeNull();
		expect(error).not.toHaveBeenCalled();
	});

	it("unmounts cleanly before the icon module resolves", () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const { unmount } = render(
			<ProjectIcon name="anchor" size={14} fallback={null} />,
		);
		unmount();
		expect(error).not.toHaveBeenCalled();
	});
});
