// Run from the project root after the production build, with server environment
// variables set. In the server container pipe this file to node --input-type=module.
// Include the rendered file only in nginx locations serving the SPA document.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { playlistUrl } = await import(
	pathToFileURL(resolve("server/dist/lib/playlist-url.js")).href
);
const playlist = playlistUrl();
assert(playlist, "Invalid LOFI_PLAYLIST_URL");
const origin = playlist.origin;
const target = process.argv[2];
if (!target) {
	console.log(
		`add_header Content-Security-Policy "media-src 'self' ${origin}; connect-src 'self' ${origin} https://fonts.googleapis.com https://fonts.gstatic.com" always;`,
	);
} else {
	// Pass the public app origin to verify both nginx and Express after deployment.
	for (const path of ["/", "/focus", "/index.html", "/api/csrf-token"]) {
		const response = await fetch(new URL(path, target), { redirect: "error" });
		assert.equal(response.status, 200, path);
		const csp = response.headers.get("content-security-policy");
		assert(csp && !csp.includes(","), `Expected one CSP on ${path}`);
		for (const key of ["media-src", "connect-src"]) {
			const directives = csp
				.split(";")
				.map((part) => part.trim().split(/\s+/))
				.filter((parts) => parts[0] === key);
			assert.equal(directives.length, 1, `${path} ${key}`);
			const expected = [key, "'self'", origin];
			if (key === "connect-src" && !path.startsWith("/api/"))
				expected.push(
					"https://fonts.googleapis.com",
					"https://fonts.gstatic.com",
				);
			assert.deepEqual(directives[0], expected, path);
		}
		await response.body?.cancel();
		console.log(path, response.status, origin);
	}
	const response = await fetch(playlist, {
		redirect: "error",
		headers: { Origin: new URL(target).origin },
	});
	assert.equal(response.status, 200);
	assert(
		["*", new URL(target).origin].includes(
			response.headers.get("access-control-allow-origin"),
		),
	);
	const { tracks } = await response.json();
	assert(Array.isArray(tracks) && tracks.length > 0);
	console.log("Playlist", tracks.length, "tracks");
}
