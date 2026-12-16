import { Folder } from "lucide-react";
import { lazy, Suspense, useId, useRef, useState } from "react";
import { inputBaseClass, inputOkClass } from "../../shared/atomClasses";
import { ProjectIcon } from "../../shared/ProjectIcon";
import { iconLabel } from "./projectIconSearch";

// The picker carries the full Lucide name map; load it only when opened.
const ProjectIconPicker = lazy(() => import("./ProjectIconPicker"));

export interface ProjectIconFieldProps {
	value: string | null;
	onChange: (next: string | null) => void;
}

/** "Icon (optional)" trigger with an inline, searchable icon picker. */
export default function ProjectIconField({
	value,
	onChange,
}: ProjectIconFieldProps) {
	const [open, setOpen] = useState(false);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const id = useId();
	const labelId = `${id}-label`;
	const valueId = `${id}-value`;
	const panelId = `${id}-panel`;

	const close = () => {
		setOpen(false);
		triggerRef.current?.focus();
	};

	return (
		<div>
			<span
				id={labelId}
				className="mb-1.5 block font-medium text-neutral-700 text-sm"
			>
				Icon (optional)
			</span>
			<button
				ref={triggerRef}
				type="button"
				aria-labelledby={`${labelId} ${valueId}`}
				aria-expanded={open}
				aria-controls={open ? panelId : undefined}
				onClick={() => setOpen((current) => !current)}
				className={`flex h-9 w-full items-center gap-2 px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${inputBaseClass} ${inputOkClass}`}
			>
				<ProjectIcon
					name={value}
					size={16}
					className="text-neutral-700"
					fallback={
						<Folder size={16} aria-hidden className="text-neutral-500" />
					}
				/>
				<span id={valueId} className="truncate text-neutral-700">
					{value ? iconLabel(value) : "No icon"}
				</span>
			</button>
			{open && (
				<Suspense
					fallback={
						<p className="mt-2 text-neutral-600 text-sm">Loading icons…</p>
					}
				>
					<ProjectIconPicker
						id={panelId}
						value={value}
						onSelect={(name) => {
							onChange(name);
							close();
						}}
						onRemove={() => {
							onChange(null);
							close();
						}}
						onClose={close}
					/>
				</Suspense>
			)}
		</div>
	);
}
