import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SettingsModal } from "./SettingsModal";

const get = vi.hoisted(() => vi.fn());
const actions = vi.hoisted(() => ({
	disconnectAccount: vi.fn(),
	connectAccount: vi.fn(),
}));
vi.mock("../../api", () => ({ api: { getConnections: get, ...actions } }));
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
it("shows rejection and refreshes status after a successful disconnect", async () => {
	get
		.mockResolvedValueOnce({ google: true, github: false })
		.mockResolvedValueOnce({ google: false, github: false });
	actions.disconnectAccount
		.mockRejectedValueOnce(new Error("Last method"))
		.mockResolvedValueOnce({});
	open();
	const button = await screen.findByRole("button", {
		name: "Disconnect Google",
	});
	fireEvent.click(button);
	await screen.findByRole("alert");
	fireEvent.click(button);
	await screen.findByRole("button", { name: "Connect Google" });
	expect(actions.disconnectAccount).toHaveBeenCalledWith("google");
	actions.connectAccount.mockRejectedValueOnce(new Error());
	fireEvent.click(screen.getByRole("button", { name: "Connect GitHub" }));
	await screen.findByRole("alert");
	expect(actions.connectAccount).toHaveBeenCalledWith("github");
});
