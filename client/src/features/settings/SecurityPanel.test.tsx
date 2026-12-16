import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SecurityPanel } from "./SecurityPanel";

const api = vi.hoisted(() => ({
	listSessions: vi.fn(),
	revokeSession: vi.fn(),
}));
vi.mock("../../api", () => ({ api }));
vi.mock("./PasswordSettings", () => ({
	PasswordSettings: () => <div>Password controls</div>,
}));
afterEach(cleanup);
it("keeps password controls and only lets another session sign out", async () => {
	api.listSessions.mockResolvedValue({
		sessions: [
			{ id: "a", current: true },
			{ id: "b", current: false },
		].map((x) => ({
			...x,
			createdAt: new Date().toISOString(),
			expiresAt: new Date().toISOString(),
		})),
	});
	api.revokeSession
		.mockRejectedValueOnce(new Error())
		.mockResolvedValueOnce({});
	render(<SecurityPanel />);
	expect(screen.getByText("Password controls")).toBeTruthy();
	await screen.findByText("Current session");
	const button = screen.getByRole("button", { name: "Sign out" });
	fireEvent.click(button);
	await screen.findByRole("alert");
	fireEvent.click(button);
	await waitFor(() => expect(screen.queryByText("Sign out")).toBeNull());
	expect(api.revokeSession).toHaveBeenCalledWith("b");
});
