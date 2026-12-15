import { useEffect, useState } from "react";
import { ApiError, api } from "../api";
import { useBoard } from "../context/BoardContext";
import type { Card, CardBlocker, WorkspaceMember } from "../types";

const inputClass =
	"min-h-9 rounded-md border border-neutral-500 bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary-600";
const buttonClass =
	"min-h-9 self-start rounded-md border border-neutral-500 bg-white px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-60";

export default function CardBlockerControl({ card }: { card: Card }) {
	const { activeWorkspaceId, cancelScheduledRefresh, refresh } = useBoard();
	const [editing, setEditing] = useState(false);
	const [saving, setSaving] = useState(false);
	const [members, setMembers] = useState<WorkspaceMember[] | null>(null);
	const [error, setError] = useState("");
	const blocker = card.blocker;

	useEffect(() => {
		if (!editing || activeWorkspaceId === null) return;
		let active = true;
		api.getWorkspaceMembers(activeWorkspaceId).then(
			({ members }) => {
				if (active) setMembers(members);
			},
			() => {
				if (active) setError("Couldn't load workspace members.");
			},
		);
		return () => {
			active = false;
		};
	}, [activeWorkspaceId, editing]);

	async function update(
		next: Pick<CardBlocker, "reason" | "ownerId" | "followUpDate"> | null,
	) {
		if (activeWorkspaceId === null || saving) return;
		setSaving(true);
		setError("");
		try {
			cancelScheduledRefresh();
			await api.updateCardBlocker(
				activeWorkspaceId,
				card.id,
				card.version,
				next,
			);
			await refresh();
			setEditing(false);
		} catch (error) {
			setError(
				error instanceof ApiError
					? error.message
					: "Couldn't save the blocker. Try again.",
			);
			if (error instanceof ApiError && error.status === 409) await refresh();
		} finally {
			setSaving(false);
		}
	}

	if (activeWorkspaceId === null) return null;
	return (
		<section className="space-y-2 border-b border-neutral-200 p-4 text-sm text-neutral-800">
			{blocker ? (
				<>
					<p className="break-words font-semibold text-error-900">
						Blocked · {blocker.reason}
					</p>
					<p>Follow-up owner · {blocker.ownerName}</p>
					{blocker.followUpDate && (
						<p>
							Follow-up date ·{" "}
							<time dateTime={blocker.followUpDate}>
								{blocker.followUpDate}
							</time>
						</p>
					)}
					<button
						className={buttonClass}
						type="button"
						disabled={saving}
						onClick={() => void update(null)}
					>
						Resolve blocker
					</button>
				</>
			) : editing ? (
				<form
					className="grid gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						const form = new FormData(event.currentTarget);
						const reason = String(form.get("reason") ?? "").trim();
						if (!reason) {
							setError("Enter a reason for the blocker.");
							return;
						}
						void update({
							reason,
							ownerId: Number(form.get("owner")),
							followUpDate: String(form.get("followUp") || "") || null,
						});
					}}
				>
					<label className="grid gap-1">
						Reason
						<textarea
							required
							name="reason"
							maxLength={500}
							rows={2}
							className={inputClass}
						/>
					</label>
					<label className="grid gap-1">
						Follow-up owner
						<select
							name="owner"
							required
							className={inputClass}
							disabled={!members}
							defaultValue=""
						>
							<option value="">
								{members ? "Choose member" : "Loading members…"}
							</option>
							{members?.map((member) => (
								<option key={member.userId} value={member.userId}>
									{member.displayName}
								</option>
							))}
						</select>
					</label>
					<label className="grid gap-1">
						Follow-up date
						<input name="followUp" type="date" className={inputClass} />
					</label>
					<div className="flex gap-2">
						<button
							type="submit"
							className={buttonClass}
							disabled={saving || !members?.length}
						>
							Save blocker
						</button>
						<button
							type="button"
							className={buttonClass}
							disabled={saving}
							onClick={() => {
								setEditing(false);
								setError("");
							}}
						>
							Cancel
						</button>
					</div>
				</form>
			) : (
				<button
					type="button"
					className={buttonClass}
					onClick={() => setEditing(true)}
				>
					Mark blocked
				</button>
			)}
			{error && (
				<p role="alert" className="text-error-900">
					{error}
				</p>
			)}
		</section>
	);
}
