import { cleanup, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { TrackerProject } from "../../types";
import TrackerProjectCard from "./TrackerProjectCard";

afterEach(cleanup);

function project(icon?: string | null): TrackerProject {
	return {
		id: 3,
		name: "Launch",
		startDate: null,
		endDate: null,
		position: 1024,
		version: 1,
		phases: [],
		...(icon !== undefined ? { icon } : {}),
	};
}

function renderCard(p: TrackerProject) {
	return render(
		<MemoryRouter>
			<TrackerProjectCard project={p} items={[]} />
		</MemoryRouter>,
	);
}

describe("TrackerProjectCard icon", () => {
	it.each([
		["a project without the icon field", undefined],
		["icon null", null],
	])("shows the folder for %s", (_label, icon) => {
		const { container } = renderCard(project(icon));
		expect(container.querySelector("svg.lucide-folder")).not.toBeNull();
		expect(container.querySelector("[data-project-icon]")).toBeNull();
	});

	it("shows the folder for an unknown icon name", async () => {
		const { container } = renderCard(project("not-a-lucide-icon"));
		await waitFor(() =>
			expect(container.querySelector("svg.lucide-folder")).not.toBeNull(),
		);
		expect(container.querySelector("[data-project-icon]")).toBeNull();
	});

	it("shows the chosen icon instead of the folder", async () => {
		const { container } = renderCard(project("rocket"));
		await waitFor(
			() =>
				expect(
					container.querySelector('svg[data-project-icon="rocket"]'),
				).not.toBeNull(),
			{ timeout: 5000 },
		);
		expect(container.querySelector("svg.lucide-folder")).toBeNull();
	});
});
