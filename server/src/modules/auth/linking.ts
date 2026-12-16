import { makeSignature } from "better-auth/crypto";
import type { auth } from "./oauth-bridge.js";

type Identity = {
	username: string | null;
	password_hash: string | null;
	email: string | null;
	email_verified: boolean;
};
export function canTransfer(target: Identity, source: Identity) {
	return Boolean(
		target.username &&
			target.password_hash &&
			!target.email &&
			!target.email_verified &&
			!source.username &&
			!source.password_hash &&
			source.email &&
			source.email_verified,
	);
}
export type Provider = "google" | "github";
export function canRemove(
	password: boolean,
	providers: string[],
	removed: Provider,
	enabled: (provider: Provider) => boolean,
) {
	return (
		password ||
		providers.some(
			(p) => (p === "google" || p === "github") && p !== removed && enabled(p),
		)
	);
}
// Camel sessions are authoritative. Only the state cookie may leave this adapter.
export async function beginLink(
	bridge: typeof auth,
	userId: number,
	provider: Provider,
	origin: string,
) {
	const ctx = await bridge.$context;
	const adapter = ctx.internalAdapter;
	const session = await adapter.createSession(String(userId));
	try {
		const signed = await makeSignature(session.token, ctx.secret);
		const headers = new Headers({
			cookie:
				ctx.authCookies.sessionToken.name +
				"=" +
				encodeURIComponent(session.token + "." + signed),
		});
		const { headers: out, response } = await bridge.api.linkSocialAccount({
			headers,
			returnHeaders: true,
			body: {
				provider,
				disableRedirect: true,
				callbackURL: origin + "/settings?connection=done",
				errorCallbackURL: origin + "/settings?connection=failed",
			},
		});
		const names = ["state", "oauth_state"].map(
			(key) => ctx.createAuthCookie(key).name,
		);
		const cookies = out
			.getSetCookie()
			.filter((raw) => names.includes(raw.split("=")[0]));
		if (!cookies.length || !response.url)
			throw new Error("Missing OAuth state");
		return { url: response.url, cookies };
	} finally {
		await adapter.deleteSession(session.token);
	}
}
