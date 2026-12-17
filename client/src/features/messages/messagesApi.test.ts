// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { ApiRequest } from "../../shared/apiRequest";
import { createMessagesApi } from "./messagesApi";

describe("createMessagesApi", () => {
	it("requests the first page without query parameters", () => {
		const request = Object.assign(
			vi.fn().mockResolvedValue({ threads: [], nextCursor: null }),
			{ stream: vi.fn(), blob: vi.fn(), raw: vi.fn() },
		) as unknown as ApiRequest;
		createMessagesApi(request).listMessageThreads(12);
		expect(request).toHaveBeenCalledWith("/workspaces/12/messages/threads");
	});

	it("passes only the cursor for the next page", () => {
		const request = Object.assign(
			vi.fn().mockResolvedValue({ threads: [], nextCursor: null }),
			{ stream: vi.fn(), blob: vi.fn(), raw: vi.fn() },
		) as unknown as ApiRequest;
		createMessagesApi(request).listMessageThreads(12, { cursor: 43 });
		expect(request).toHaveBeenCalledWith(
			"/workspaces/12/messages/threads?cursor=43",
		);
	});
});
