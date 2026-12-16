import { useEffect, useState } from "react";
import { api } from "../../api";

const labels = { google: "Google", github: "GitHub" };
export function ConnectedAccounts() {
	const [data, setData] = useState<Awaited<
		ReturnType<typeof api.getConnections>
	> | null>(null);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		if (failed) return;
		let live = true;
		api.getConnections().then(
			(value) => {
				if (live) setData(value);
			},
			() => {
				if (live) setFailed(true);
			},
		);
		return () => {
			live = false;
		};
	}, [failed]);
	return (
		<section className="space-y-4 text-sm text-content">
			<h3 className="text-md font-semibold">Connected accounts</h3>
			<p className="text-muted">
				These accounts let you sign in to Camel. Manage GitHub issue sync in
				your workspace.
			</p>
			{failed ? (
				<p role="alert">
					Could not load accounts.{" "}
					<button
						type="button"
						className="underline"
						onClick={() => {
							setFailed(false);
						}}
					>
						Retry
					</button>
				</p>
			) : !data ? (
				<p role="status">Loading accounts…</p>
			) : (
				(["google", "github"] as const).map((provider) => (
					<div
						className="flex items-center justify-between gap-3 border-b border-line py-3"
						key={provider}
					>
						<strong>{labels[provider]}</strong>
						<span className="text-muted">
							{data[provider] ? "Connected" : "Not connected"}
						</span>
					</div>
				))
			)}
		</section>
	);
}
