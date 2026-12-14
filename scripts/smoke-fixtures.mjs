// In-memory API fixtures shared by scripts/react-migration-smoke.mjs and
// scripts/route-budget.mjs. Paths are relative to /api with the workspace
// prefix (/workspaces/7) already stripped. Mutations stay in the callers.
export const user = {
	id: 1,
	username: "tester",
	displayName: "Tester",
	emailVerified: true,
};
export const workspace = {
	id: 7,
	name: "Workspace",
	role: "owner",
	isPersonal: false,
	memberCount: 1,
};
export const status = {
	id: 1,
	kind: "status",
	name: "Backlog",
	position: 1,
	colour: "#888888",
	slot: "backlog",
	category: "unstarted",
};
export const metrics = {
	throughput: 5,
	wipCount: 3,
	avgLeadTimeMs: 86400000,
	avgCycleTimeMs: 43200000,
};
export const weeks = [2, 1, 0].map((n) => ({
	...metrics,
	weekStart: new Date(Date.now() - n * 604800000).toISOString(),
	throughput: 5 + n,
}));

// A fresh card per caller, because the smoke script mutates its copy.
export function makeCard() {
	const now = new Date().toISOString();
	return {
		id: 12,
		key: "QA-12",
		title: "Review release",
		description: "",
		columnId: 1,
		version: 1,
		position: 1024,
		createdAt: now,
		updatedAt: now,
		startedAt: null,
		doneAt: null,
		dueDate: null,
		labels: [],
		assignees: [],
		attachments: [],
	};
}

export function fixtureFor(path, url, card) {
	const columns = ["Queue", "Working"].map((title, index) => ({
		id: index + 1,
		title,
		position: (index + 1) * 1024,
		wipLimit: null,
		policy: "",
		isDone: false,
		isSignable: false,
		color: null,
		cards: card.columnId === index + 1 ? [card] : [],
	}));
	const fixtures = {
		"/auth/me": { user },
		"/workspaces": { workspaces: [workspace], pendingInvites: [] },
		"/board": { columns },
		"/settings": { settings: {} },
		"/activity": { events: [] },
		"/presence": { users: [] },
		"/workload": { members: [], unassigned: 0 },
		"/metrics": metrics,
		"/metrics/history": { weeks },
		"/tracker/vocabularies":
			url.searchParams.get("kind") === "status" ? [status] : [],
		"/tracker/projects": [],
		"/stars": [],
		"/work-items": [
			{
				...card,
				id: 13,
				key: "QA-13",
				title: "Tracker review",
				source: "tracker",
				status,
				priority: null,
			},
		],
		"/chat/threads": [{ id: 42, title: "Conversation" }],
		"/chat/threads/42": [],
	};
	return (
		fixtures[path] ?? {
			items: [],
			members: [],
			enabled: false,
			notifications: [],
			unreadCount: 0,
			users: [],
		}
	);
}
