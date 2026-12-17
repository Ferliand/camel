import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProfileSettingsPanel } from "./SettingsPanels";

const mocks = vi.hoisted(() => ({
	save: vi.fn(),
	update: vi.fn(),
	user: {
		username: "ada",
		displayName: "Ada",
		email: "a@example.org" as string | null,
		emailVerified: true,
	},
}));
vi.mock("../../shared/WorkspaceContext", () => ({
	useWorkspace: () => ({ user: mocks.user, onDisplayNameChange: mocks.update }),
}));
vi.mock("../../api", () => ({ api: { updateProfile: mocks.save } }));
vi.mock("./AvatarSection", () => ({ AvatarSection: () => null }));
vi.mock("./PasswordSettings", () => ({ PasswordSettings: () => null }));
afterEach(cleanup);
it("shows account details and preserves edits on failure", async () => {
	render(<ProfileSettingsPanel />);
	expect(screen.getByText("a@example.org")).toBeTruthy();
	expect(screen.getByText("Verified")).toBeTruthy();
	expect(screen.getByText("@ada")).toBeTruthy();
	const input = screen.getByLabelText("Display name") as HTMLInputElement;
	fireEvent.change(input, { target: { value: "Jane" } });
	mocks.save.mockRejectedValueOnce(new Error("offline"));
	fireEvent.click(screen.getByText("Save name"));
	await screen.findByRole("alert");
	expect(input.value).toBe("Jane");
	mocks.save.mockResolvedValueOnce({ displayName: "Jane" });
	fireEvent.click(screen.getByText("Save name"));
	await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith("Jane"));
});
it("handles missing email", () => {
	mocks.user.email = null;
	render(<ProfileSettingsPanel />);
	expect(screen.getByText("No email added")).toBeTruthy();
});
