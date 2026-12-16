import { lazy, type ReactNode, Suspense } from "react";
import type { ProjectIconGlyphProps } from "./ProjectIconGlyph";

function GlyphLoadFailed({ fallback }: ProjectIconGlyphProps) {
	return <>{fallback}</>;
}

// The glyph module carries the whole Lucide name map, so it stays out of the
// entry graph. A failed chunk load shows the fallback instead of throwing.
const LazyGlyph = lazy(() =>
	import("./ProjectIconGlyph").catch(() => ({ default: GlyphLoadFailed })),
);

interface Props {
	/** Kebab-case Lucide name stored on the project, if any. */
	name: string | null | undefined;
	size: number;
	className?: string;
	/** Rendered when the project has no icon or the name is unknown. */
	fallback: ReactNode;
}

/** A project's chosen Lucide icon, or `fallback` when it has none. */
export function ProjectIcon({ name, size, className, fallback }: Props) {
	if (!name) return <>{fallback}</>;
	return (
		<span
			className="inline-grid shrink-0 place-items-center"
			style={{ width: size, height: size }}
		>
			<Suspense fallback={null}>
				<LazyGlyph
					name={name}
					size={size}
					className={className}
					fallback={fallback}
				/>
			</Suspense>
		</span>
	);
}
