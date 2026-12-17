export function ThreadListSkeleton() {
	return (
		<div role="status" className="space-y-1 p-2">
			<span className="sr-only">Loading conversations…</span>
			{Array.from({ length: 4 }, (_, index) => (
				<div
					key={index}
					aria-hidden
					className="flex items-center gap-3 rounded-lg p-3 animate-pulse motion-reduce:animate-none"
				>
					<div className="h-10 w-10 shrink-0 rounded-full bg-neutral-100" />
					<div className="min-w-0 flex-1 space-y-2">
						<div className="h-3 w-2/5 rounded-full bg-neutral-100" />
						<div className="h-3 w-3/4 rounded-full bg-neutral-100" />
						<div className="h-3 w-1/2 rounded-full bg-neutral-100" />
					</div>
				</div>
			))}
		</div>
	);
}
