import { useNavigate } from "react-router";
import { useWorkspace } from "../../shared/WorkspaceContext";
import type { WorkItemSource } from "../../types";
import { useFocusTaskChoice } from "./useFocusTaskChoice";

export type FocusEntryButtonProps = {
	source: WorkItemSource;
	taskId: number;
	taskKey?: string | null;
};

export default function FocusEntryButton(props: FocusEntryButtonProps) {
	const { focusModeEnabled } = useWorkspace();
	if (!focusModeEnabled) {
		return null;
	}
	return <FocusEntryButtonInner {...props} />;
}

function FocusEntryButtonInner({ source, taskId }: FocusEntryButtonProps) {
	const navigate = useNavigate();
	const { choose, pending, dialog } = useFocusTaskChoice({
		onOpened: () => navigate("/focus"),
	});

	return (
		<>
			<button
				type="button"
				disabled={pending}
				onClick={() => void choose(source, taskId)}
				className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1.5 text-sm font-medium text-primary-700 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-60"
			>
				Focus on this task
			</button>
			{dialog}
		</>
	);
}
