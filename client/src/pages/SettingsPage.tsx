import { useLocation } from "react-router";
import {
	ProfileSettingsPanel,
	WorkspaceSettingsPanel,
} from "../features/settings";

export default function SettingsPage() {
	const { hash } = useLocation();

	return (
		<div className="mx-auto max-w-2xl p-6">
			<WorkspaceSettingsPanel focusInvite={hash === "#invite-member"} />
			<ProfileSettingsPanel />
		</div>
	);
}
