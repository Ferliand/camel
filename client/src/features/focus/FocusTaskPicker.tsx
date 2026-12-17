import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "../../api";
import type { MyWorkItem } from "../../shared/myWorkTypes";
import { useShowToast } from "../../shared/ToastContext";
import { useWorkspace } from "../../shared/WorkspaceContext";
import { useFocusSession } from "./FocusSessionContext";

const LOAD_ERROR =
	"Couldn't load your tasks. Check your connection and try again.";

const retryClass =
	"inline-flex h-9 items-center rounded-full border border-neutral-300 bg-white px-3 text-sm font-medium text-primary-700 shadow-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 motion-reduce:transition-none";

const rowClass =
	"flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-neutral-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none";

type ListState =
	| { status: "loading" }
	| { status: "error" }
	| { status: "ready"; items: MyWorkItem[] };

function useMyOpenTasks(workspaceId: number | null) {
	const [state, setState] = useState<ListState>({ status: "loading" });
	const [attempt, setAttempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the Retry refetch trigger.
	useEffect(() => {
		if (workspaceId === null) return;
		let active = true;
		setState({ status: "loading" });
		api
			.listMyWork({ scope: "active", workspaceId })
			.then((response) => {
				if (active) setState({ status: "ready", items: response.items });
			})
			.catch(() => {
				if (active) setState({ status: "error" });
			});
		return () => {
			active = false;
		};
	}, [workspaceId, attempt]);

	const retry = useCallback(() => setAttempt((n) => n + 1), []);
	return { state, retry };
}

function TaskRow({
	item,
	disabled,
	onPick,
}: {
	item: MyWorkItem;
	disabled: boolean;
	onPick: (item: MyWorkItem) => void;
}) {
	return (
		<li>
			<button
				type="button"
				disabled={disabled}
				onClick={() => onPick(item)}
				className={rowClass}
			>
				<span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-900">
					{item.title}
				</span>
				{item.key ? (
					<span className="shrink-0 font-mono text-xs text-neutral-500">
						{item.key}
					</span>
				) : null}
				<span className="shrink-0 rounded-full bg-neutral-200 px-2 py-0.5 text-xs text-neutral-600">
					{item.source === "board" ? "Board" : "Tracker"}
				</span>
			</button>
		</li>
	);
}

export default function FocusTaskPicker() {
	const { activeWorkspaceId } = useWorkspace();
	const { focus } = useFocusSession();
	const showToast = useShowToast();
	const { state, retry } = useMyOpenTasks(activeWorkspaceId);
	const [pending, setPending] = useState(false);

	const pick = useCallback(
		async (item: MyWorkItem) => {
			setPending(true);
			try {
				await focus({ source: item.source, taskId: item.id });
			} catch (err) {
				// The context already adopted the live session; the page shows it.
				const adoptedLive =
					err instanceof ApiError &&
					err.code === "session_active" &&
					err.session;
				if (!adoptedLive) {
					showToast("Couldn't start focus. Try again.", "error");
				}
			} finally {
				setPending(false);
			}
		},
		[focus, showToast],
	);

	return (
		<section aria-labelledby="focus-picker-title" className="w-full max-w-lg">
			<h1
				id="focus-picker-title"
				className="text-balance text-center text-lg font-medium text-neutral-900 md:text-xl"
			>
				What do you want to focus on?
			</h1>
			<div className="mt-8">
				{state.status === "loading" ? (
					<p className="text-center text-sm text-neutral-500">
						Loading your tasks…
					</p>
				) : null}
				{state.status === "error" ? (
					<div className="flex flex-col items-center gap-4">
						<p className="max-w-[46ch] text-center text-sm text-error-900">
							{LOAD_ERROR}
						</p>
						<button type="button" onClick={retry} className={retryClass}>
							Retry
						</button>
					</div>
				) : null}
				{state.status === "ready" && state.items.length === 0 ? (
					<p className="text-center text-sm text-neutral-500">
						No open tasks assigned to you.
					</p>
				) : null}
				{state.status === "ready" && state.items.length > 0 ? (
					<>
						<h2 className="px-3 text-xs font-medium text-neutral-500">
							Assigned to you
						</h2>
						<ul className="mt-2 flex flex-col gap-0.5">
							{state.items.map((item) => (
								<TaskRow
									key={`${item.source}-${item.id}`}
									item={item}
									disabled={pending}
									onPick={pick}
								/>
							))}
						</ul>
					</>
				) : null}
			</div>
		</section>
	);
}
