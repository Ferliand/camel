import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SettingsModal } from "./SettingsModal";

const get = vi.hoisted(() => vi.fn());
vi.mock("../../api", () => ({ api: { getConnections: get } }));
vi.mock("./SettingsPanels", () => ({
	ProfileSettingsPanel: () => null,
	WorkspaceSettingsPanel: () => null,
}));
afterEach(cleanup);
function open() {
	const change = vi.fn();
	const props = {
		onSectionChange: change,
		onClose: vi.fn(),
		focusInvite: false,
	};
	const view = render(<SettingsModal {...props} section="profile" />);
	fireEvent.click(screen.getByRole("button", { name: "Connected accounts" }));
	expect(change).toHaveBeenCalledWith("connections");
	view.rerender(<SettingsModal {...props} section={change.mock.calls[0][0]} />);
}
it("shows personal providers separately", async () => {
	get.mockResolvedValueOnce({ google: true, github: false });
	open();
	expect(
		(await screen.findByText("Connected")).parentElement?.textContent,
	).toContain("Google");
	expect(
		screen.getByText("Not connected").parentElement?.textContent,
	).toContain("GitHub");
});
it("does not present an error as disconnected", async () => {
	get.mockRejectedValueOnce(new Error());
	open();
	await screen.findByRole("alert");
	expect(screen.queryByText("Not connected")).toBeNull();
});
