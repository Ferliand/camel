import { useCallback, useEffect, useState } from "react";
import { type BoardCardFilters, EMPTY_BOARD_FILTERS } from "./boardCardFilters";

export const densities = ["Compact", "Default", "Comfortable"] as const;
type Layout = { density: (typeof densities)[number]; collapsed: number[] };
type View = Layout & { name: string; filters: BoardCardFilters };
type Preferences = Layout & { views: View[] };

const initial: Preferences = { density: "Default", collapsed: [], views: [] };
function validLayout(value: Layout) {
	return (
		value &&
		densities.includes(value.density) &&
		Array.isArray(value.collapsed) &&
		value.collapsed.every(Number.isSafeInteger)
	);
}
function validView(view: View) {
	if (!validLayout(view) || typeof view.name !== "string" || !view.filters)
		return false;
	const { labelId, projectId, assigneeId, dueThisWeek } = view.filters;
	return (
		typeof dueThisWeek === "boolean" &&
		[labelId, projectId, assigneeId].every(
			(id) => id === null || Number.isSafeInteger(id),
		)
	);
}
function read(key: string | null): Preferences {
	if (!key) return initial;
	try {
		const prefs = JSON.parse(localStorage.getItem(key) ?? "null");
		if (
			validLayout(prefs) &&
			Array.isArray(prefs.views) &&
			prefs.views.every(validView)
		)
			return prefs;
	} catch {
		/* Private browsing can block storage. */
	}
	return initial;
}

export function usePersonalBoard(
	userId: number | undefined,
	workspaceId: number | null,
) {
	const key =
		userId && workspaceId
			? `camel.board.personal.v1.${userId}.${workspaceId}`
			: null;
	const load = () => ({
		key,
		workspaceId,
		prefs: read(key),
		filters: EMPTY_BOARD_FILTERS,
	});
	const [state, setState] = useState(load);
	const [storageError, setStorageError] = useState(false);
	if (state.key !== key || state.workspaceId !== workspaceId) setState(load());
	const { prefs, filters } = state;
	useEffect(() => {
		if (!key || state.key !== key) return;
		try {
			localStorage.setItem(key, JSON.stringify(prefs));
			setStorageError(false);
		} catch {
			setStorageError(true);
		}
	}, [key, state.key, prefs]);

	const setFilters = (filters: BoardCardFilters) =>
		setState((prev) => ({ ...prev, filters }));
	const update = (patch: Partial<Preferences>) =>
		setState((prev) => ({ ...prev, prefs: { ...prev.prefs, ...patch } }));
	const toggleColumn = useCallback((id: number) => {
		setState((prev) => {
			const { collapsed } = prev.prefs;
			return {
				...prev,
				prefs: {
					...prev.prefs,
					collapsed: collapsed.includes(id)
						? collapsed.filter((n) => n !== id)
						: [...collapsed, id],
				},
			};
		});
	}, []);
	const apply = (view: View) =>
		setState((prev) => ({
			...prev,
			filters: view.filters,
			prefs: {
				...prev.prefs,
				density: view.density,
				collapsed: view.collapsed,
			},
		}));
	const save = (name: string) =>
		update({
			views: [
				...prefs.views,
				{ name, filters, density: prefs.density, collapsed: prefs.collapsed },
			],
		});
	const remove = (name: string) =>
		update({ views: prefs.views.filter((view) => view.name !== name) });
	return {
		prefs,
		filters,
		setFilters,
		update,
		toggleColumn,
		apply,
		save,
		remove,
		storageError,
	};
}
export type PersonalBoard = ReturnType<typeof usePersonalBoard>;
