import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRow = vi.hoisted(() => ({
	value: undefined as
		| { key_number: number | null; workspace_name: string | null }
		| undefined,
}));

vi.mock("../../db/kysely.js", () => {
	const chain: any = {};
	for (const m of ["selectFrom", "innerJoin", "select", "where"]) {
		chain[m] = vi.fn(() => chain);
	}
	chain.executeTakeFirst = vi.fn(async () => mockRow.value);
	return { db: chain };
});

vi.mock("../../realtime.js", () => ({ publishEvent: vi.fn() }));

import { publishEvent } from "../../realtime.js";
import { publishCardWorkspaceEvent } from "./card-events.js";

const actor = { id: 1, username: "a", displayName: "A" } as any;

describe("publishCardWorkspaceEvent", () => {
	beforeEach(() => {
		vi.mocked(publishEvent).mockClear();
	});

	it("merges extra payload fields with the resolved key", async () => {
		mockRow.value = { key_number: 4, workspace_name: "Camel" };
		await publishCardWorkspaceEvent(7, {
			type: "card.reordered",
			actor,
			cardId: 3,
			extraPayload: { rebalanced: true, key: "WRONG" },
		});
		const event = vi.mocked(publishEvent).mock.calls[0]?.[1] as any;
		expect(event).not.toHaveProperty("extraPayload");
		expect(event.payload.rebalanced).toBe(true);
		expect(event.payload.key).not.toBe("WRONG");
		expect(event.payload.key).toMatch(/-4$/);
	});

	it("keeps the extra fields for a card without a key", async () => {
		mockRow.value = undefined;
		await publishCardWorkspaceEvent(7, {
			type: "card.moved",
			actor,
			cardId: 3,
			extraPayload: { rebalanced: true },
		});
		expect(vi.mocked(publishEvent).mock.calls[0]?.[1]).toMatchObject({
			type: "card.moved",
			cardId: 3,
			payload: { rebalanced: true },
		});
	});

	it("publishes only the key when no extra payload is given", async () => {
		mockRow.value = { key_number: 4, workspace_name: "Camel" };
		await publishCardWorkspaceEvent(7, {
			type: "card.updated",
			actor,
			cardId: 3,
		});
		const event = vi.mocked(publishEvent).mock.calls[0]?.[1] as any;
		expect(Object.keys(event.payload)).toEqual(["key"]);
	});
});
