/**
 * Guards and fixtures for the dev seed (`npm run db:seed`). Kept free of any
 * database import so they can be unit-tested without a connection.
 */

const PRODUCTION_ENVS = new Set(["production", "container-production"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export type SeedEnv = {
	NODE_ENV?: string;
	DATABASE_URL?: string;
	ALLOW_REMOTE_SEED?: string;
};

function isLocalHost(hostname: string): boolean {
	return LOCAL_HOSTS.has(hostname) || hostname.endsWith(".localhost");
}

/**
 * The seed creates a verified account with a well-known password, so it
 * must never reach a real database. Refuse production outright, and refuse
 * any database that is not on this machine unless ALLOW_REMOTE_SEED=1.
 */
export function assertSeedAllowed(env: SeedEnv): void {
	if (env.NODE_ENV && PRODUCTION_ENVS.has(env.NODE_ENV)) {
		throw new Error(
			`Refusing to seed with NODE_ENV=${env.NODE_ENV}: the seed creates a demo account with a known password (not for production).`,
		);
	}
	let hostname: string;
	try {
		hostname = new URL(env.DATABASE_URL ?? "").hostname;
	} catch (err) {
		throw new Error("Refusing to seed: DATABASE_URL is missing or invalid.", {
			cause: err,
		});
	}
	if (!isLocalHost(hostname) && env.ALLOW_REMOTE_SEED !== "1") {
		throw new Error(
			`Refusing to seed the non-local database host "${hostname}". Set ALLOW_REMOTE_SEED=1 if this really is a throwaway database.`,
		);
	}
}

/**
 * The demo user is email-verified on purpose: the email gate
 * (requireEmailVerified) would otherwise block every API call, leaving the
 * seeded login useless for checking a worktree by hand. This is the one
 * deliberate exception to schema.sql's "do not flip email_verified for
 * password users", which is about real accounts. The `.localhost` address
 * can never receive mail (RFC 6761).
 */
export function demoUserValues(passwordHash: string) {
	return {
		username: "demo",
		display_name: "Demo User",
		email: "demo@camel.localhost",
		email_verified: true,
		password_hash: passwordHash,
	};
}
