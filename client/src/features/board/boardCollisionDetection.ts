import { type CollisionDetection, closestCorners } from "@dnd-kit/core";

// Placeholder for issue #287: still plain closestCorners, so the new tests
// show the flicker before the fix lands.
export function boardCollisionDetection(
	args: Parameters<CollisionDetection>[0],
	_activeColumnId: number | undefined,
) {
	return closestCorners(args);
}
