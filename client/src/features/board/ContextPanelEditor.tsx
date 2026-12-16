import type { ReactNode } from "react";
import { useCardEditingLease } from "../../shared/useCardEditingLease";
import { ContextPanelEditorView } from "./ContextPanelEditorView";
import {
	type ContextPanelEditorInput,
	useContextPanelEditor,
} from "./useContextPanelEditor";

export function ContextPanelEditor({
	board,
	card,
	columnTitle = null,
	comments,
	headerActions,
	onClose,
	renderFocusEntryButton,
	saveCard,
	children,
}: ContextPanelEditorInput & {
	onClose: () => void;
	columnTitle?: string | null;
	comments?: ReactNode;
	headerActions?: ReactNode;
	children?: ReactNode;
}) {
	const lease = useCardEditingLease(card.id);
	const viewProps = useContextPanelEditor({
		board,
		card,
		renderFocusEntryButton,
		saveCard,
	});
	return (
		<ContextPanelEditorView
			{...viewProps}
			columnTitle={columnTitle}
			comments={comments}
			headerActions={headerActions}
			onClose={onClose}
			onEditingStart={lease.focus}
			onEditingInput={lease.begin}
			onEditingEnd={lease.blur}
			save={async () => {
				lease.end();
				await viewProps.save();
			}}
			children={children}
		/>
	);
}
