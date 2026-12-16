import type { LucideIcon } from "lucide-react";
import { tagClass } from "../../shared/atomClasses";

const emptyClass =
	"board-optional inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-sm px-1 text-[12px] font-normal text-neutral-600 hover:bg-neutral-100 hover:text-ink";

/**
 * Closed face of a card's project or phase chip: the name in a neutral pill,
 * or a muted "No …" chip when unset.
 */
export function CardPlacementFace({
	icon: Icon,
	label,
	name,
	emptyText,
}: {
	icon: LucideIcon;
	label: string;
	name: string | null;
	emptyText: string;
}) {
	if (!name) {
		return (
			<span className={emptyClass} title={emptyText}>
				<Icon size={15} aria-hidden />
				<span className="sr-only">{emptyText}</span>
			</span>
		);
	}
	return (
		<span
			className={`${tagClass} max-w-full min-w-0 gap-1.5 bg-neutral-100 text-neutral-700`}
			title={`${label}: ${name}`}
		>
			<Icon size={12} className="shrink-0" aria-hidden />
			<span className="sr-only">{label}: </span>
			<span className="truncate">{name}</span>
		</span>
	);
}
