import { X } from "lucide-react";
import { useCallback, useEffect } from "react";

interface Props {
	src: string;
	alt: string;
	onClose: () => void;
}

export function ImagePreview({ src, alt, onClose }: Props) {
	const handleKeyDown = useCallback(
		(e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		},
		[onClose],
	);

	useEffect(() => {
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [handleKeyDown]);

	return (
		<div
			role="dialog"
			aria-label="Image preview"
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
			onClick={onClose}
		>
			<button
				type="button"
				onClick={onClose}
				aria-label="Close preview"
				className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
			>
				<X size={20} aria-hidden />
			</button>
			<img
				src={src}
				alt={alt}
				className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-xl"
				onClick={(e) => e.stopPropagation()}
			/>
		</div>
	);
}
