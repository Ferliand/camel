/** Small, side-on mascot drawn for the scroll track. The two pairs of legs
 * move independently so the silhouette still reads at scrollbar size. */
export function RunningCamel() {
	return (
		<svg
			className="camel-runner"
			viewBox="0 0 56 48"
			fill="none"
			aria-hidden="true"
		>
			<g className="camel-runner-stride">
				<path
					className="camel-runner-leg camel-runner-leg-far"
					d="m19 29 3 8-3 6h4m16-15-4 9 2 6h4"
				/>
				<path
					className="camel-runner-leg camel-runner-leg-near"
					d="m15 28-3 9 2 6h4m20-15 3 8 2 7h4"
				/>
				<path
					className="camel-runner-body"
					d="M8 24c2-3 4-4 7-5l3-5c2-4 6-5 9-1l4 6 5 1c3-1 4-5 5-10l1-4 4 2 5 1c3 1 4 4 1 6l-5 1c-1 7-3 13-7 16H19c-6 0-11-2-11-8Z"
				/>
				<path className="camel-runner-tail" d="M9 24c-4 0-6 3-6 6" />
				<circle className="camel-runner-eye" cx="47" cy="11" r="1.3" />
			</g>
		</svg>
	);
}
