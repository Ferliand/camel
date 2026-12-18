import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { LegacyInboxRedirect } from "./LegacyInboxRedirect";

function Location() {
	const location = useLocation();
	return <output>{location.pathname}</output>;
}
describe("LegacyInboxRedirect", () => {
	it("replaces /inbox with /messages", () => {
		render(
			<MemoryRouter initialEntries={["/inbox"]}>
				<Routes>
					<Route path="/inbox" element={<LegacyInboxRedirect />} />
					<Route path="/messages" element={<Location />} />
				</Routes>
			</MemoryRouter>,
		);
		expect(screen.getByText("/messages")).toBeTruthy();
	});
});
