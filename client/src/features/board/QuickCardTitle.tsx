import { Check, Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TASK_TITLE_MAX_LENGTH } from "../../shared/TaskTitleEditor";
import type { Card } from "../../types";
import { CardInlineEditFrame } from "./CardInlineEditFrame";
import type { CardSaveHandler } from "./CardView";

const action =
	"inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-neutral-700 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-50";

export function QuickCardTitle({
	card,
	done,
	save,
}: {
	card: Card;
	done: boolean;
	save?: CardSaveHandler;
}) {
	const [draft, setDraft] = useState<{ title: string; version: number } | null>(
		null,
	);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const editing = draft !== null;
	useEffect(() => {
		if (editing) input.current?.select();
	}, [editing]);
	function close() {
		setDraft(null);
		setError("");
		requestAnimationFrame(() => trigger.current?.focus());
	}
	async function submit() {
		if (!draft || !save || saving || !draft.title.trim()) return;
		const title = draft.title.trim();
		if (title === card.title) {
			close();
			return;
		}
		setSaving(true);
		try {
			const result = await save(card.id, { title, version: draft.version });
			if (result === "saved") close();
			else if (result === "conflict")
				setError("Card changed. Cancel and reopen to edit the latest title.");
			else setError("Could not save. Try again.");
		} catch {
			setError("Could not save. Try again.");
		} finally {
			setSaving(false);
		}
	}
	if (draft)
		return (
			<CardInlineEditFrame className="min-w-0 flex-1">
				<span className="flex items-center gap-1">
					<input
						ref={input}
						value={draft.title}
						readOnly={saving}
						aria-label="Card title"
						maxLength={TASK_TITLE_MAX_LENGTH}
						className="min-w-0 flex-1 rounded-sm border border-neutral-500 px-1.5 py-1 text-sm text-ink focus-visible:outline-2 focus-visible:outline-primary-600"
						onChange={(e) => setDraft({ ...draft, title: e.target.value })}
						onKeyDown={(e) => {
							if (e.nativeEvent.isComposing || saving) return;
							if (e.key === "Escape") {
								e.preventDefault();
								close();
							}
							if (e.key === "Enter") {
								e.preventDefault();
								void submit();
							}
						}}
					/>
					<button
						type="button"
						className={action}
						aria-label="Save title"
						disabled={saving || !draft.title.trim()}
						onClick={() => void submit()}
					>
						<Check size={15} aria-hidden />
					</button>
					<button
						type="button"
						className={action}
						aria-label="Cancel title edit"
						disabled={saving}
						onClick={close}
					>
						<X size={15} aria-hidden />
					</button>
				</span>
				{error && (
					<span role="alert" className="text-sm text-error-900">
						{error}
					</span>
				)}
			</CardInlineEditFrame>
		);
	return (
		<>
			<p
				className={`min-w-0 flex-1 break-words text-[14px] font-semibold leading-5 ${done ? "text-neutral-600" : "text-ink"}`}
			>
				{card.title}
			</p>
			{save && (
				<CardInlineEditFrame>
					<button
						ref={trigger}
						type="button"
						className={`${action} board-optional`}
						aria-label={`Edit title for ${card.title}`}
						title="Edit title"
						onClick={() =>
							setDraft({ title: card.title, version: card.version })
						}
					>
						<Pencil size={13} aria-hidden />
					</button>
				</CardInlineEditFrame>
			)}
		</>
	);
}
