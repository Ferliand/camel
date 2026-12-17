import { Navigate } from "react-router";

export function LegacyInboxRedirect() {
	return <Navigate to="/messages" replace />;
}
