import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "../../api";
import type { MyWorkItem } from "../../shared/myWorkTypes";
import { useShowToast } from "../../shared/ToastContext";
import { useWorkspace } from "../../shared/WorkspaceContext";
import { type SearchResult, useSearchResults } from "../search";
import { useFocusSession } from "./FocusSessionContext";
import {
	moveFocusWithArrows,
	type PickerRow,
	PickerStatus,
	TaskRows,
} from "./FocusTaskRows";

const LOAD_ERROR =
	"Couldn't load your tasks. Check your connection and try again.";
const SEARCH_ERROR =
	"Couldn't search tasks. Check your connection and try again.";
const SEARCH_MAX_LENGTH = 120;

const retryClass =
	"inline-flex h-9 items-center rounded-full border border-neutral-300 bg-white px-3 text-sm font-medium text-primary-700 shadow-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 motion-reduce:transition-none";

const searchClass =
	"h-10 w-full rounded-full border border-neutral-300 bg-white px-4 text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

type ListState =
	| { status: "loading" }
	| { status: "error" }
	| { status: "ready"; rows: PickerRow[] };

function fromMyWork(item: MyWorkItem): PickerRow {
	return {
		rowKey: `${item.source}-${item.id}`,
		id: item.id,
		source: item.source,
		title: item.title,
		taskKey: item.key ?? null,
	};
}

function fromSearch(results: SearchResult[]): PickerRow[] {
	return results.flatMap((result) =>
		result.kind === "task" && result.source
			? [
					{
						rowKey: `${result.source}-${result.targetId}`,
						id: result.targetId,
						source: result.source,
						title: result.title,
						taskKey: null,
					},
				]
			: [],
	);
}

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
				if (active) {
					setState({ status: "ready", rows: response.items.map(fromMyWork) });
				}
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

export default function FocusTaskPicker() {
	const { activeWorkspaceId } = useWorkspace();
	const { focus } = useFocusSession();
	const showToast = useShowToast();
	const { state, retry } = useMyOpenTasks(activeWorkspaceId);
	const [query, setQuery] = useState("");
	const search = useSearchResults(true, activeWorkspaceId, query);
	const [pending, setPending] = useState(false);
	const boxRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const searching = query.trim() !== "";

	const pick = useCallback(
		async (row: PickerRow) => {
			setPending(true);
			try {
				await focus({ source: row.source, taskId: row.id });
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

	const searchRows = fromSearch(search.rows);

	return (
		<section
			aria-labelledby="focus-picker-title"
			className="w-full max-w-lg"
			onKeyDown={(event) =>
				moveFocusWithArrows(event, boxRef.current, listRef.current)
			}
		>
			<h1
				id="focus-picker-title"
				className="text-balance text-center text-lg font-medium text-neutral-900 md:text-xl"
			>
				What do you want to focus on?
			</h1>
			<input
				ref={boxRef}
				type="search"
				aria-label="Search tasks"
				placeholder="Search tasks…"
				maxLength={SEARCH_MAX_LENGTH}
				value={query}
				onChange={(event) => setQuery(event.target.value)}
				className={`mt-8 ${searchClass}`}
			/>
			<div ref={listRef} className="mt-6">
				{searching ? (
					search.loading ? (
						<PickerStatus>Searching…</PickerStatus>
					) : search.error ? (
						<PickerStatus>{SEARCH_ERROR}</PickerStatus>
					) : searchRows.length === 0 ? (
						<PickerStatus>No tasks match. Try another search.</PickerStatus>
					) : (
						<TaskRows rows={searchRows} disabled={pending} onPick={pick} />
					)
				) : state.status === "loading" ? (
					<PickerStatus>Loading your tasks…</PickerStatus>
				) : state.status === "error" ? (
					<div className="flex flex-col items-center gap-4">
						<PickerStatus>{LOAD_ERROR}</PickerStatus>
						<button type="button" onClick={retry} className={retryClass}>
							Retry
						</button>
					</div>
				) : state.rows.length === 0 ? (
					<PickerStatus>No open tasks assigned to you.</PickerStatus>
				) : (
					<>
						<h2 className="px-3 text-xs font-medium text-neutral-500">
							Assigned to you
						</h2>
						<TaskRows rows={state.rows} disabled={pending} onPick={pick} />
					</>
				)}
			</div>
		</section>
	);
}
