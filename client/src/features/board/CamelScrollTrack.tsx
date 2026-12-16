import {
	type CSSProperties,
	type KeyboardEvent,
	type RefObject,
	useLayoutEffect,
	useState,
} from "react";
import { RunningCamel } from "./RunningCamel";
import "./camelScrollTrack.css";

interface Props {
	axis: "horizontal" | "vertical";
	label: string;
	viewportId: string;
	viewportRef: RefObject<HTMLDivElement | null>;
	contentRef: RefObject<HTMLDivElement | null>;
}

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

export function CamelScrollTrack({
	axis,
	label,
	viewportId,
	viewportRef,
	contentRef,
}: Props) {
	const horizontal = axis === "horizontal";
	const positionKey = horizontal ? "scrollLeft" : "scrollTop";
	const contentKey = horizontal ? "scrollWidth" : "scrollHeight";
	const sizeKey = horizontal ? "clientWidth" : "clientHeight";
	const [limit, setLimit] = useState(0);
	const [offset, setOffset] = useState(0);
	const [walking, setWalking] = useState(false);
	const [backward, setBackward] = useState(false);

	useLayoutEffect(() => {
		const viewport = viewportRef.current;
		const content = contentRef.current;
		if (!viewport || !content) return;
		let previous = viewport[positionKey];
		let frame = 0;
		let idleTimer: ReturnType<typeof setTimeout> | undefined;
		const update = () => {
			const max = Math.max(0, viewport[contentKey] - viewport[sizeKey]);
			const next = clamp(viewport[positionKey], max);
			setLimit(max);
			setOffset(next);
			if (max > 0) viewport.dataset.camelScroll = axis;
			else delete viewport.dataset.camelScroll;
			if (next !== previous && max > 0) {
				setBackward(next < previous);
				setWalking(true);
				clearTimeout(idleTimer);
				idleTimer = setTimeout(() => setWalking(false), horizontal ? 180 : 520);
			}
			previous = next;
		};
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(update);
		};
		const observer =
			typeof ResizeObserver === "undefined"
				? undefined
				: new ResizeObserver(schedule);
		observer?.observe(viewport);
		observer?.observe(content);
		window.addEventListener("resize", schedule);
		viewport.addEventListener("scroll", schedule, { passive: true });
		update();
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(idleTimer);
			window.removeEventListener("resize", schedule);
			viewport.removeEventListener("scroll", schedule);
			observer?.disconnect();
			delete viewport.dataset.camelScroll;
		};
	}, [
		axis,
		contentKey,
		contentRef,
		horizontal,
		positionKey,
		sizeKey,
		viewportRef,
	]);

	function setScroll(value: number) {
		const viewport = viewportRef.current;
		if (!viewport) return;
		viewport[positionKey] = clamp(value, limit);
		setOffset(clamp(viewport[positionKey], limit));
	}

	function handleKey(event: KeyboardEvent<HTMLInputElement>) {
		const viewport = viewportRef.current;
		if (!viewport) return;
		let next: number;
		switch (event.key) {
			case "ArrowLeft":
			case "ArrowUp":
				next = offset - 40;
				break;
			case "ArrowRight":
			case "ArrowDown":
				next = offset + 40;
				break;
			case "PageUp":
				next = offset - viewport[sizeKey];
				break;
			case "PageDown":
				next = offset + viewport[sizeKey];
				break;
			default:
				return;
		}
		event.preventDefault();
		setScroll(next);
	}

	if (limit <= 0) return null;
	const progress = offset / limit;
	return (
		<div
			className="camel-track"
			data-axis={axis}
			data-walking={walking || undefined}
			data-backward={backward || undefined}
			style={{ "--camel-progress": progress } as CSSProperties}
		>
			<div className="camel-track-path" aria-hidden="true">
				<span className="camel-track-progress" />
				{horizontal && <span className="camel-track-oasis" />}
				<span className="camel-track-thumb">
					{!horizontal && <span className="camel-track-idle-marker" />}
					<RunningCamel />
				</span>
			</div>
			<input
				type="range"
				className="camel-track-input"
				aria-label={label}
				aria-controls={viewportId}
				aria-orientation={axis}
				aria-valuetext={`${Math.round(progress * 100)}%`}
				max={limit}
				step="any"
				value={offset}
				onChange={(event) => setScroll(event.currentTarget.valueAsNumber)}
				onKeyDown={handleKey}
			/>
		</div>
	);
}
