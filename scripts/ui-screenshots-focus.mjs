// Screenshots of the Focus page (#363) for the UI screenshots workflow: the
// task picker at /focus, then a running session started from it.
//
// Seeds one card assigned to the demo user through the real API, so the
// picker's "Assigned to you" list has a row to pick. Runs last, and finishes
// the session and deletes the card at the end, so the other shots and the
// e2e steps after them never see a live session.
//
// No Playwright import here, so test:guards can load it without a browser.
import { apiFor } from "./ui-screenshots-collab.mjs";

const CARD_TITLE = "Draft the release notes";

/** Shots in comment order. */
export const FOCUS_SHOTS = [
	{ name: "focus-picker", title: "Focus: task picker" },
	{ name: "focus-session", title: "Focus: running session" },
];

export async function shootFocus({ page, baseUrl, capture, settle, errors }) {
	const fail = (name, error) =>
		errors.push({ name, error: String(error?.message ?? error) });
	const saved = await page.evaluate(() =>
		localStorage.getItem("activeWorkspaceId"),
	);
	const workspaceId = Number(saved);
	if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
		fail("focus seed", `no active workspace (${saved})`);
		return;
	}
	const api = apiFor(page, baseUrl, workspaceId);
	const finishSession = async () => {
		const { session } = await api("get", "/focus-session");
		if (!session) return;
		await api("patch", "/focus-session", {
			action: "finish",
			version: session.version,
			sessionId: session.id,
		});
	};

	let cardId = null;
	try {
		// /focus shows the picker only when no session is live.
		await finishSession();
		const me = await page.request.get(`${baseUrl}/api/auth/me`);
		const userId = (await me.json()).user.id;
		const { columns } = await api("get", "/board");
		const columnId = columns.find((column) => !column.isDone)?.id;
		if (!columnId) throw new Error("the board has no open column");
		cardId = (
			await api("post", "/cards", {
				columnId,
				title: CARD_TITLE,
				assigneeIds: [userId],
			})
		).id;

		const [pickerShot, sessionShot] = FOCUS_SHOTS;
		const row = page.getByRole("button", { name: CARD_TITLE }).first();
		let picked = false;
		try {
			await page.goto(`${baseUrl}/focus`);
			await page
				.getByRole("heading", { name: "What do you want to focus on?" })
				.waitFor({ timeout: 30_000 });
			await row.waitFor({ timeout: 30_000 });
			await settle(page);
			await capture(page, pickerShot.name, pickerShot.title);
			picked = true;
		} catch (error) {
			fail(pickerShot.name, error);
		}
		if (picked) {
			try {
				await row.click();
				const start = page.getByRole("button", { name: "Start", exact: true });
				await start.waitFor({ timeout: 30_000 });
				await start.click();
				await page
					.getByRole("button", { name: "Choose another task", exact: true })
					.waitFor({ timeout: 30_000 });
				await settle(page);
				await capture(page, sessionShot.name, sessionShot.title);
			} catch (error) {
				fail(sessionShot.name, error);
			}
		}
	} catch (error) {
		fail("focus seed", error);
	} finally {
		await finishSession().catch(() => undefined);
		// The delete answers 200 or 204; a cleanup failure never fails a shot.
		if (cardId !== null) {
			await api("delete", `/cards/${cardId}`).catch(() => undefined);
		}
	}
}
