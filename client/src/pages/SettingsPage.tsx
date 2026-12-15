import { useEffect } from "react";
import { Navigate, useLocation } from "react-router";
import { useSettingsModal } from "../features/settings";

/**
 * Deep link: /settings opens the Settings modal over the board.
 * /settings#invite-member opens Workspace with the invite field focused.
 */
export default function SettingsPage() {
	const { hash } = useLocation();
	const { openSettings } = useSettingsModal();

	useEffect(() => {
		const invite = hash === "#invite-member";
		openSettings(invite ? "workspace" : "profile", { focusInvite: invite });
	}, [hash, openSettings]);

	return <Navigate to="/board" replace />;
}
