import { useDroppable } from "@dnd-kit/core";
import { Trash2 } from "lucide-react";

/**
 * Drag-to-delete target. The droppable is an invisible strip over the page
 * header (`h-24` on mobile where the header starts at the top; `md:h-27` on
 * desktop, where the header card sits 12px down and ends near 108px). It is
 * always mounted so the droppable stays registered, and `pointer-events-none`
 * so header controls stay clickable. The red circle only appears while a
 * dragged card is over the strip, so the trash never sits on top of the cards.
 * Dropping anywhere in the strip soft deletes the card — the drop is handled in
 * useBoardDragInteractions' onDragEnd via over.id. Keyboard drags never reach
 * it (see boardCollisionDetection).
 */
export default function TrashZone({ visible }: { visible: boolean }) {
	const { setNodeRef, isOver } = useDroppable({ id: "trash" });
	const shown = visible && isOver;

	return (
		<div
			ref={setNodeRef}
			aria-hidden
			className="pointer-events-none fixed inset-x-0 top-0 z-50 h-24 md:h-27"
		>
			<div
				data-trash-circle
				aria-hidden={!shown}
				className={`absolute top-7 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full bg-error-500 text-white shadow-lg ring-4 ring-error-500/30 transition-[opacity,scale] duration-150 motion-reduce:transition-none ${
					shown ? "scale-100 opacity-100" : "scale-75 opacity-0"
				}`}
			>
				<Trash2 size={24} aria-hidden />
			</div>
		</div>
	);
}
