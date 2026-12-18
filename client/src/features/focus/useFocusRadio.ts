import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { FocusSessionState } from "./focusTypes";

function read(key: string) {
	try {
		return localStorage.getItem("focus.radio." + key);
	} catch {
		return null;
	}
}
function save(key: string, value: boolean | number) {
	try {
		localStorage.setItem("focus.radio." + key, String(value));
	} catch {
		// Preferences remain usable in memory when storage is blocked.
	}
}
async function playlist(signal: AbortSignal) {
	const { playlistUrl } = await api.focus.getConfig();
	if (signal.aborted) throw new DOMException("Aborted", "AbortError");
	if (!playlistUrl) throw Error("Missing playlist");
	const base = new URL(playlistUrl);
	if (base.protocol !== "https:" || base.origin === location.origin)
		throw Error("Invalid audio origin");
	const response = await fetch(playlistUrl, {
		signal,
		credentials: "omit",
		redirect: "error",
	});
	if (!response.ok) throw Error("Playlist unavailable");
	const { tracks } = await response.json();
	if (!Array.isArray(tracks) || !tracks.length) throw Error("Empty playlist");
	return tracks.map((track) => {
		if (
			typeof track?.title !== "string" ||
			!track.title.trim() ||
			typeof track.path !== "string" ||
			!track.path.trim()
		)
			throw Error("Invalid track");
		const url = new URL(track.path, base);
		if (
			url.protocol !== "https:" ||
			url.origin !== base.origin ||
			url.username ||
			url.password
		)
			throw Error("Invalid track URL");
		return { title: track.title as string, src: url.href };
	});
}

export function useFocusRadio(id?: number, state?: FocusSessionState) {
	const [enabled, setEnabled] = useState(() => read("enabled") === "true");
	useEffect(() => {
		function stopOnOptOut(event: StorageEvent) {
			if (event.storageArea && event.storageArea !== window.localStorage)
				return;
			if (
				event.key === null ||
				(event.key === "focus.radio.enabled" && event.newValue !== "true")
			)
				setEnabled(false);
		}
		window.addEventListener("storage", stopOnOptOut);
		return () => window.removeEventListener("storage", stopOnOptOut);
	}, []);
	const [volume, setVolume] = useState(() => {
		const raw = read("volume");
		return raw?.trim() && Number(raw) >= 0 && Number(raw) <= 1
			? Number(raw)
			: 0.4;
	});
	const [muted, setMuted] = useState(false);
	const [failed, setFailed] = useState(false);
	const [title, setTitle] = useState("");
	const retryAction = useRef<(() => void) | null>(null);
	const player = useRef<HTMLAudioElement | null>(null);
	const activeId =
		enabled && (state === "running" || state === "paused") ? id : undefined;
	const running = state === "running";
	useEffect(() => {
		setFailed(false);
		setTitle("");
		if (activeId === undefined) return;
		const audio = new Audio();
		player.current = audio;
		return () => {
			player.current = null;
			audio.pause();
			audio.removeAttribute("src");
			audio.load();
		};
	}, [activeId]);
	useEffect(() => {
		const audio = player.current;
		if (activeId === undefined || !audio) return;
		audio.volume = volume;
		audio.muted = muted;
	}, [activeId, volume, muted]);
	const queue = useRef<{
		tracks: Awaited<ReturnType<typeof playlist>>;
		index: number;
	} | null>(null);
	useEffect(() => {
		const audio = player.current;
		if (activeId === undefined || !audio || !running) return;
		const controller = new AbortController();
		const { signal } = controller;
		setFailed(false);
		function fail() {
			if (!signal.aborted) setFailed(true);
		}
		let mediaFailed = Boolean(audio.error);
		audio.onerror = () => {
			mediaFailed = true;
			fail();
		};
		async function start(element: HTMLAudioElement) {
			if (!element.src) {
				const tracks = await playlist(signal);
				if (signal.aborted) return;
				queue.current = { tracks, index: 0 };
				element.src = tracks[0].src;
				setTitle(tracks[0].title);
			}
			await element.play();
		}
		let generation = 0;
		function advance(element: HTMLAudioElement) {
			const list = queue.current;
			if (!list || list.tracks.length < 2) return false;
			list.index = (list.index + 1) % list.tracks.length;
			const track = list.tracks[list.index];
			element.src = track.src;
			setTitle(track.title);
			return true;
		}
		const attempt = (next = false) => {
			if (signal.aborted) return;
			const current = ++generation;
			setFailed(false);
			const advanced = next && advance(audio);
			if (mediaFailed && !advanced) audio.load();
			mediaFailed = false;
			void start(audio).catch(() => {
				if (current === generation) fail();
			});
		};
		audio.onended = () => attempt(true);
		retryAction.current = () => attempt(mediaFailed);
		attempt();
		return () => {
			retryAction.current = null;
			controller.abort();
			audio.onended = null;
			audio.onerror = null;
			audio.pause();
		};
	}, [activeId, running]);
	return {
		enabled,
		volume,
		muted,
		failed,
		title,
		running,
		retry() {
			retryAction.current?.();
		},
		toggle() {
			save("enabled", !enabled);
			setEnabled(!enabled);
		},
		toggleMute() {
			setMuted(!muted);
		},
		changeVolume(value: number) {
			save("volume", value);
			setVolume(value);
			setMuted(false);
		},
	};
}
