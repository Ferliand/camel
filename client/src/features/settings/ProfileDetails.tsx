import { useState } from "react";
import { api } from "../../api";
import { inputBaseClass, inputOkClass } from "../../shared/atomClasses";
import { useWorkspace } from "../../shared/WorkspaceContext";
export function ProfileDetails() {
	const { user, onDisplayNameChange } = useWorkspace();
	const [name, setName] = useState(user.displayName);
	const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
		"idle",
	);
	const disabled =
		!name.trim() || name.trim() === user.displayName || status === "saving";
	return (
		<form
			className="mb-6 space-y-3"
			onSubmit={async (event) => {
				event.preventDefault();
				if (disabled) return;
				setStatus("saving");
				try {
					const { displayName } = await api.updateProfile(name.trim());
					onDisplayNameChange?.(displayName);
					setName(displayName);
					setStatus("saved");
				} catch {
					setStatus("error");
				}
			}}
		>
			<h3 className="font-semibold text-content">Profile</h3>
			<p className="text-sm text-muted">@{user.username}</p>
			<div className="flex flex-wrap gap-2 text-sm text-content">
				<span className="break-all">{user.email || "No email added"}</span>
				{user.email && (
					<span className="text-muted">
						{user.emailVerified ? "Verified" : "Unverified"}
					</span>
				)}
			</div>
			<label className="block text-sm text-content">
				Display name
				<input
					className={`${inputBaseClass} ${inputOkClass} mt-1`}
					required
					maxLength={50}
					value={name}
					disabled={status === "saving"}
					onChange={(event) => {
						setName(event.target.value);
						setStatus("idle");
					}}
				/>
			</label>
			<button
				type="submit"
				className="rounded-md bg-action px-3 py-2 text-sm text-white disabled:opacity-50"
				disabled={disabled}
			>
				Save name
			</button>
			{status === "error" && (
				<p role="alert">Could not save your name. Try again.</p>
			)}
			{status === "saved" && <p role="status">Name saved.</p>}
		</form>
	);
}
