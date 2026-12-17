import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockListMyWork, mockUseFocusSession, mockUseWorkspace, mockShowToast } =
	vi.hoisted(() => ({
		mockListMyWork: vi.fn(),
		mockUseFocusSession: vi.fn(),
		mockUseWorkspace: vi.fn(),
		mockShowToast: vi.fn(),
	}));

vi.mock("../../api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../../api")>();
	return {
		...actual,
		api: { listMyWork: (...a: unknown[]) => mockListMyWork(...a) },
	};
});

vi.mock("./FocusSessionContext", () => ({
	useFocusSession: () => mockUseFocusSession(),
}));

vi.mock("../../shared/WorkspaceContext", () => ({
	useWorkspace: () => mockUseWorkspace(),
}));

vi.mock("../../shared/ToastContext", () => ({
	useShowToast: () => mockShowToast,
}));

import { ApiError } from "../../api";
import { makeFocusSession } from "../../shared/focusFixtures.test-support";
import FocusTaskPicker from "./FocusTaskPicker";

const WORKSPACE_ID = 7;

const boardItem = {
	id: 481,
	key: "CAM-1",
	title: "Fix the login form",
	source: "board",
};
const trackerItem = {
	id: 77,
	key: "OPS-2",
	title: "Write the release notes",
	source: "tracker",
};

let focus: ReturnType<typeof vi.fn>;
let start: ReturnType<typeof vi.fn>;

beforeEach(() => {
	mockListMyWork.mockReset();
	mockShowToast.mockReset();
	focus = vi.fn().mockResolvedValue(undefined);
	start = vi.fn();
	mockUseFocusSession.mockReturnValue({
		session: null,
		focus,
		start,
	});
	mockUseWorkspace.mockReturnValue({ activeWorkspaceId: WORKSPACE_ID });
});

afterEach(() => {
	cleanup();
});

describe("FocusTaskPicker (#363)", () => {
	it("lists my unfinished board and tracker tasks in this workspace", async () => {
		mockListMyWork.mockResolvedValue({
			items: [boardItem, trackerItem],
			nextCursor: null,
		});

		render(<FocusTaskPicker />);

		expect(screen.getByText("Loading your tasks…")).toBeTruthy();
		const board = await screen.findByRole("button", {
			name: /Fix the login form/,
		});
		expect(board.textContent).toContain("CAM-1");
		expect(board.textContent).toContain("Board");
		const tracker = screen.getByRole("button", {
			name: /Write the release notes/,
		});
		expect(tracker.textContent).toContain("Tracker");
		expect(mockListMyWork).toHaveBeenCalledWith({
			scope: "active",
			workspaceId: WORKSPACE_ID,
		});
	});

	it("shows an empty state when nothing is assigned", async () => {
		mockListMyWork.mockResolvedValue({ items: [], nextCursor: null });

		render(<FocusTaskPicker />);

		expect(
			await screen.findByText("No open tasks assigned to you."),
		).toBeTruthy();
	});

	it("shows an error with Retry that loads the list again", async () => {
		mockListMyWork
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValueOnce({ items: [boardItem], nextCursor: null });

		render(<FocusTaskPicker />);

		expect(
			await screen.findByText(
				"Couldn't load your tasks. Check your connection and try again.",
			),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		expect(
			await screen.findByRole("button", { name: /Fix the login form/ }),
		).toBeTruthy();
		expect(mockListMyWork).toHaveBeenCalledTimes(2);
	});

	it("picking a task opens it ready and never starts the timer", async () => {
		let resolveFocus: () => void = () => {};
		focus.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					resolveFocus = resolve;
				}),
		);
		mockListMyWork.mockResolvedValue({
			items: [boardItem, trackerItem],
			nextCursor: null,
		});

		render(<FocusTaskPicker />);
		fireEvent.click(
			await screen.findByRole("button", { name: /Write the release notes/ }),
		);

		expect(focus).toHaveBeenCalledWith({ source: "tracker", taskId: 77 });
		expect(
			(
				screen.getByRole("button", {
					name: /Fix the login form/,
				}) as HTMLButtonElement
			).disabled,
		).toBe(true);
		resolveFocus();
		await waitFor(() => expect(focus).toHaveBeenCalledTimes(1));
		expect(start).not.toHaveBeenCalled();
	});

	it("toasts when focus can't start", async () => {
		focus.mockRejectedValue(new ApiError("boom", 500));
		mockListMyWork.mockResolvedValue({ items: [boardItem], nextCursor: null });

		render(<FocusTaskPicker />);
		fireEvent.click(
			await screen.findByRole("button", { name: /Fix the login form/ }),
		);

		await waitFor(() =>
			expect(mockShowToast).toHaveBeenCalledWith(
				"Couldn't start focus. Try again.",
				"error",
			),
		);
	});

	it("stays quiet when another session is already live", async () => {
		focus.mockRejectedValue(
			new ApiError(
				"Session active",
				409,
				"session_active",
				undefined,
				undefined,
				makeFocusSession(),
			),
		);
		mockListMyWork.mockResolvedValue({ items: [boardItem], nextCursor: null });

		render(<FocusTaskPicker />);
		fireEvent.click(
			await screen.findByRole("button", { name: /Fix the login form/ }),
		);

		await waitFor(() => expect(focus).toHaveBeenCalled());
		await Promise.resolve();
		expect(mockShowToast).not.toHaveBeenCalled();
	});
});
