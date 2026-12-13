/**
 * Hide the previous scope's content from assistive tech and the tab order
 * while the next scope loads. No visual change: under the 200ms loading delay
 * any dim reads as a blink.
 */
export function staleAttributes(stale: boolean) {
	return stale ? { "aria-hidden": true, inert: true } : {};
}
