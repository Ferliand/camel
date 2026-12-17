import { useCallback, useEffect, useRef, useState } from "react";
import type { FocusSession } from "./focusTypes";

/**
 * State for "Choose another task" on the focus screen. Closing returns the
 * cursor to the button; a switch to another session closes the picker, while
 * same-session updates (version bumps, live events) keep it open.
 */
export function useChooseAnotherTask(session: FocusSession | null) {
	const [choosing, setChoosing] = useState(false);
	const chooseButtonRef = useRef<HTMLButtonElement>(null);
	const restoreFocus = useRef(false);

	const open = useCallback(() => setChoosing(true), []);
	const close = useCallback(() => {
		restoreFocus.current = true;
		setChoosing(false);
	}, []);

	useEffect(() => {
		if (choosing || !restoreFocus.current) return;
		restoreFocus.current = false;
		chooseButtonRef.current?.focus();
	}, [choosing]);

	const sessionId = session?.id;
	const sessionTaskId = session?.taskId;
	// biome-ignore lint/correctness/useExhaustiveDependencies: id and task are the session's identity.
	useEffect(() => {
		setChoosing(false);
	}, [sessionId, sessionTaskId]);

	return { choosing, open, close, chooseButtonRef };
}
