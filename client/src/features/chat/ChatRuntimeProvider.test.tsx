// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatRuntimeProvider } from "./ChatRuntimeProvider";
import { ChatPanel, LocalComposer } from "./ui";

const submit = vi.hoisted(() => vi.fn());

vi.mock("./useChatStream", () => ({
	useChatStream: () => ({
		messages: [],
		retry: vi.fn(),
		canRetry: true,
		overflowError: null,
		overflowMessage: null,
		send: vi.fn(),
		runModelTurn: async function* (text: string, signal: AbortSignal) {
			submit(text, signal);
			yield { content: [{ type: "text" as const, text: "" }] };
		},
	}),
}));

describe("ChatRuntimeProvider", () => {
	afterEach(cleanup);

	beforeEach(() => {
		global.ResizeObserver = class {
			observe() {}
			unobserve() {}
			disconnect() {}
		} as typeof ResizeObserver;
	});

	it("renders assistant-ui primitives without AuiProvider error", () => {
		render(
			<ChatRuntimeProvider threadId="42" workspaceId={7}>
				<ChatPanel />
			</ChatRuntimeProvider>,
		);
		expect(screen.getByPlaceholderText("Message Camel…")).toBeTruthy();
	});

	it("submits once and clears the composer under StrictMode", async () => {
		submit.mockClear();
		render(
			<StrictMode>
				<ChatRuntimeProvider threadId="42" workspaceId={7}>
					<LocalComposer />
				</ChatRuntimeProvider>
			</StrictMode>,
		);
		const input = screen.getByPlaceholderText("Message Camel…");
		fireEvent.change(input, { target: { value: "Show my tasks" } });
		expect(screen.getByDisplayValue("Show my tasks")).toBe(input);
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		await waitFor(() => {
			expect(submit).toHaveBeenCalledWith(
				"Show my tasks",
				expect.any(AbortSignal),
			);
			expect(input).toHaveProperty("value", "");
		});
		expect(submit).toHaveBeenCalledTimes(1);
	});

	it("styles the composer with the brief input and primary button atoms", () => {
		render(
			<ChatRuntimeProvider threadId="42" workspaceId={7}>
				<ChatPanel />
			</ChatRuntimeProvider>,
		);
		const input = screen.getByPlaceholderText("Message Camel…");
		expect(input.className).toContain("rounded-md");
		expect(input.className).toContain("border-neutral-500");
		expect(input.className).toContain("bg-white");
		const send = screen.getByRole("button", { name: "Send" });
		expect(send.className).toContain("bg-ink");
		expect(send.className).toContain("rounded-full");
		expect(send.className).toContain("inline-flex");
	});
});
