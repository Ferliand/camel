import { useEffect } from "react";
import { Navigate, useLocation } from "react-router";
import { useSettingsModal } from "../features/settings";
import { useShowToast } from "../shared/ToastContext";

/**
 * Deep link: /settings opens the Settings modal over the board.
 * /settings#invite-member opens Workspace with the invite field focused.
 */
export default function SettingsPage() {
	const { hash, search } = useLocation();
	const showToast = useShowToast();
	const { openSettings } = useSettingsModal();

	const connection = new URLSearchParams(search).get("connection");
	useEffect(() => {
		if (connection === "failed")
			showToast(
				"Could not connect that account. Check whether it belongs to another user.",
				"error",
			);
	}, [connection, showToast]);
	useEffect(() => {
		if (connection === "failed" || connection === "done") {
			openSettings("connections");
			return;
		}
		const invite = hash === "#invite-member";
		openSettings(invite ? "workspace" : "profile", { focusInvite: invite });
	}, [hash, openSettings, connection]);

	return <Navigate to="/board" replace />;
}
