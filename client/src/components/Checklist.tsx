import { Check, Plus, Trash2 } from "lucide-react";
import { memo, useCallback, useRef, useState } from "react";
import { api } from "../api";
import { useBoard } from "../context/BoardContext";

export interface ChecklistItem {
	id: number;
	cardId: number;
	text: string;
	done: boolean;
	position: number;
	assigneeId: number | null;
	dueDate: string | null;
	createdAt: string;
	doneAt: string | null;
	version: number;
}

interface Props {
	cardId: number;
	items: ChecklistItem[];
	onUpdate: (items: ChecklistItem[]) => void;
}

export const Checklist = memo(function Checklist({
	cardId,
	items,
	onUpdate,
}: Props) {
	const { activeWorkspaceId, showToast } = useBoard();
	const [newItemText, setNewItemText] = useState("");
	const [editingId, setEditingId] = useState<number | null>(null);
	const [editingText, setEditingText] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);

	const total = items.length;
	const done = items.filter((i) => i.done).length;
	const progress = total === 0 ? 0 : Math.round((done / total) * 100);

	const handleAdd = useCallback(async () => {
		if (!newItemText.trim() || activeWorkspaceId === null) return;

		try {
			const newItem = await api.createChecklistItem(activeWorkspaceId, cardId, newItemText.trim());
			onUpdate([...items, newItem]);
			setNewItemText("");
			inputRef.current?.focus();
		} catch {
			showToast("Couldn't add item. Try again.", "error");
		}
	}, [newItemText, activeWorkspaceId, cardId, items, onUpdate, showToast]);

	const handleToggle = useCallback(
		async (item: ChecklistItem) => {
			if (activeWorkspaceId === null) return;

			try {
				const updated = await api.updateChecklistItem(
					activeWorkspaceId,
					cardId,
					item.id,
					{ done: !item.done, version: item.version },
				);
				onUpdate(items.map((i) => (i.id === item.id ? updated : i)));
			} catch {
				showToast("Couldn't update item. Try again.", "error");
			}
		},
		[activeWorkspaceId, cardId, items, onUpdate, showToast],
	);

	const handleDelete = useCallback(
		async (item: ChecklistItem) => {
			if (activeWorkspaceId === null) return;

			try {
				await api.deleteChecklistItem(activeWorkspaceId, cardId, item.id);
				onUpdate(items.filter((i) => i.id !== item.id));
			} catch {
				showToast("Couldn't delete item. Try again.", "error");
			}
		},
		[activeWorkspaceId, cardId, items, onUpdate, showToast],
	);

	const handleEditStart = useCallback((item: ChecklistItem) => {
		setEditingId(item.id);
		setEditingText(item.text);
	}, []);

	const handleEditSave = useCallback(
		async (item: ChecklistItem) => {
			if (!editingText.trim() || activeWorkspaceId === null) {
				setEditingId(null);
				return;
			}

			try {
				const updated = await api.updateChecklistItem(
					activeWorkspaceId,
					cardId,
					item.id,
					{ text: editingText.trim(), version: item.version },
				);
				onUpdate(items.map((i) => (i.id === item.id ? updated : i)));
				setEditingId(null);
			} catch {
				showToast("Couldn't update item. Try again.", "error");
			}
		},
		[editingText, activeWorkspaceId, cardId, items, onUpdate, showToast],
	);

	return (
		<section aria-label="Checklist" className="space-y-3">
			<div className="flex items-center justify-between">
				<h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-600">
					Checklist
				</h3>
				{total > 0 && (
					<span className="text-xs text-neutral-500">
						{done}/{total} ({progress}%)
					</span>
				)}
			</div>

			{/* Progress bar */}
			{total > 0 && (
				<div className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
					<div
						className="h-full bg-success-500 transition-all duration-300"
						style={{ width: `${progress}%` }}
					/>
				</div>
			)}

			{/* Items list */}
			<ul className="space-y-1">
				{items.map((item) => (
					<li
						key={item.id}
						className="group flex items-center gap-2 rounded-md px-2 py-1 hover:bg-neutral-100"
					>
						<button
							onClick={() => handleToggle(item)}
							className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
								item.done
									? "border-success-500 bg-success-500 text-white"
									: "border-neutral-300 hover:border-primary-500"
							}`}
							aria-label={item.done ? "Mark as incomplete" : "Mark as complete"}
						>
							{item.done && <Check size={10} strokeWidth={3} />}
						</button>

						{editingId === item.id ? (
							<input
								autoFocus
								value={editingText}
								onChange={(e) => setEditingText(e.target.value)}
								onBlur={() => handleEditSave(item)}
								onKeyDown={(e) => {
									if (e.key === "Enter") handleEditSave(item);
									if (e.key === "Escape") setEditingId(null);
								}}
								className="flex-1 rounded border border-primary-500 bg-white px-1.5 py-0.5 text-sm text-neutral-900 focus:outline-none"
							/>
						) : (
							<span
								onDoubleClick={() => handleEditStart(item)}
								className={`flex-1 text-sm ${
									item.done
										? "text-neutral-400 line-through"
										: "text-neutral-700"
								}`}
							>
								{item.text}
							</span>
						)}

						<button
							onClick={() => handleDelete(item)}
							className="shrink-0 rounded p-0.5 text-neutral-400 opacity-0 transition-opacity hover:text-error-500 group-hover:opacity-100"
							aria-label="Delete item"
						>
							<Trash2 size={12} />
						</button>
					</li>
				))}
			</ul>

			{/* Add new item */}
			<div className="flex items-center gap-2">
				<input
					ref={inputRef}
					value={newItemText}
					onChange={(e) => setNewItemText(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") handleAdd();
					}}
					placeholder="Add an item..."
					className="flex-1 rounded-md border border-neutral-200 px-2 py-1.5 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-primary-500 focus:outline-none"
				/>
				<button
					onClick={() => handleAdd()}
					disabled={!newItemText.trim()}
					className="rounded-md bg-primary-600 px-2 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
				>
					<Plus size={14} />
				</button>
			</div>
		</section>
	);
});
