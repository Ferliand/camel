import { expect, it, vi } from "vitest";
import { beginLink, canRemove, canTransfer } from "./linking.js";

const pending = {
	username: null,
	password_hash: null,
	email: "new@example.test",
	email_verified: true,
};
const owner = {
	username: "owner",
	password_hash: "hash",
	email: null,
	email_verified: false,
};
it("never transfers another registered identity or replaces a verified email", () => {
	expect(canTransfer(owner, pending)).toBe(true);
	expect(canTransfer(owner, { ...pending, username: "other" })).toBe(false);
	expect(canTransfer(owner, { ...pending, password_hash: "hash" })).toBe(false);
	expect(
		canTransfer(
			{ ...owner, email: "own@example.test", email_verified: true },
			pending,
		),
	).toBe(false);
});
it("requires an independent configured login", () => {
	expect(canRemove(false, ["google", "google"], "google", () => true)).toBe(
		false,
	);
	expect(canRemove(false, ["google", "github"], "google", () => false)).toBe(
		false,
	);
	expect(canRemove(false, ["google", "github"], "google", () => true)).toBe(
		true,
	);
	expect(canRemove(true, ["github"], "github", () => false)).toBe(true);
});
it.each([
	true,
	false,
])("binds the link to the active user and clears the bridge session on success or failure %s", async (fail) => {
	const adapter = {
		createSession: vi.fn().mockResolvedValue({ token: "private" }),
		deleteSession: vi.fn(),
	};
	const headers = new Headers();
	headers.append("set-cookie", "state=challenge; HttpOnly");
	headers.append("set-cookie", "session=private");
	const linkSocialAccount = vi.fn().mockImplementation(async () => {
		if (fail) throw new Error("collision");
		return { headers, response: { url: "https://example.org" } };
	});
	const auth = {
		$context: Promise.resolve({
			internalAdapter: adapter,
			secret: "test-secret",
			authCookies: { sessionToken: { name: "session" } },
			createAuthCookie: (name: string) => ({ name }),
		}),
		api: { linkSocialAccount },
	};
	const result = beginLink(auth as any, 7, "google", "https://camel.test");
	if (fail) await expect(result).rejects.toThrow("collision");
	else
		expect(await result).toEqual({
			url: "https://example.org",
			cookies: ["state=challenge; HttpOnly"],
		});
	expect(adapter.createSession).toHaveBeenCalledWith("7");
	expect(adapter.deleteSession).toHaveBeenCalledWith("private");
});
