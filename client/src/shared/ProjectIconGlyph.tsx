import { DynamicIcon, type IconName, iconNames } from "lucide-react/dynamic";
import type { ReactNode } from "react";

// Loaded only through a dynamic import: the Lucide name map is ~60 KB gzip.
const PROJECT_ICON_NAMES: ReadonlySet<string> = new Set(iconNames);

/** Every Lucide icon name, for the picker (import only behind a lazy boundary). */
export const projectIconNames: readonly IconName[] = iconNames;

/** True when `name` is a Lucide icon this build can render. */
export function isProjectIconName(
	name: string | null | undefined,
): name is IconName {
	return typeof name === "string" && PROJECT_ICON_NAMES.has(name);
}

// Stable component so DynamicIcon does not remount its fallback per render.
function IconPlaceholder() {
	return null;
}

export interface ProjectIconGlyphProps {
	name: string;
	size: number;
	className?: string;
	fallback: ReactNode;
}

/** Renders a known Lucide icon by name, or `fallback` for an unknown name. */
export default function ProjectIconGlyph({
	name,
	size,
	className,
	fallback,
}: ProjectIconGlyphProps) {
	if (!isProjectIconName(name)) return <>{fallback}</>;
	return (
		<DynamicIcon
			name={name}
			size={size}
			className={className}
			aria-hidden
			data-project-icon={name}
			fallback={IconPlaceholder}
		/>
	);
}
