import { useEffect, useRef } from "react";
import { api } from "../../api";
import type { MessageThread } from "./messagesTypes";

const COMMENT_TYPES = new Set(["mentioned", "replied", "commented"]);
type CardSubscription = (
	listener: (event: {
		type: string;
		cardId: number;
		workspaceId?: number;
	}) => void,
) => () => void;
type CreatedSubscription = (
	listener: (event: { cardId: number | null; type: string }) => void,
) => () => void;

export function useThreadLiveUpdates(args: {
	workspaceId: number | null;
	openCardId: number | null;
	subscribeCardEvents: CardSubscription;
	subscribeCreated: CreatedSubscription;
	connectionRevision: number;
	loading: boolean;
	upsert: (thread: MessageThread) => void;
	remove: (cardId: number) => void;
	clearRead: (cardId: number) => void;
	refreshFirstPage: () => void | Promise<void>;
}) {
	const requests = useRef(
		new Map<number, { running: boolean; trailing: boolean }>(),
	);
	const generation = useRef(0);
	const workspace = useRef(args.workspaceId);
	const openCardId = useRef(args.openCardId);
	const callbacks = useRef(args);
	workspace.current = args.workspaceId;
	openCardId.current = args.openCardId;
	callbacks.current = args;
	const ready = useRef(false);
	const priorRevision = useRef(args.connectionRevision);
	const readyWorkspace = useRef(args.workspaceId);
	useEffect(() => {
		if (readyWorkspace.current !== args.workspaceId) {
			readyWorkspace.current = args.workspaceId;
			ready.current = false;
			priorRevision.current = args.connectionRevision;
		}
		if (args.loading) return;
		ready.current = true;
	}, [args.loading, args.workspaceId, args.connectionRevision]);
	useEffect(() => {
		if (args.loading || !ready.current) return;
		if (priorRevision.current !== args.connectionRevision)
			void args.refreshFirstPage();
		priorRevision.current = args.connectionRevision;
	}, [args.loading, args.connectionRevision, args.refreshFirstPage]);
	useEffect(() => {
		if (workspace.current !== args.workspaceId) {
			workspace.current = args.workspaceId;
			generation.current++;
		}
		const current = generation.current;
		return () => {
			if (
				generation.current === current &&
				workspace.current !== args.workspaceId
			)
				generation.current++;
		};
	}, [args.workspaceId]);
	useEffect(
		() => () => {
			generation.current++;
		},
		[],
	);
	useEffect(() => {
		if (args.workspaceId === null) return;
		const workspaceId = args.workspaceId;
		const current = generation.current;
		const fetchCard = (cardId: number, clear = false) => {
			if (clear && cardId !== openCardId.current)
				callbacks.current.clearRead(cardId);
			const state = requests.current.get(cardId) ?? {
				running: false,
				trailing: false,
			};
			if (state.running) {
				state.trailing = true;
				return;
			}
			state.running = true;
			requests.current.set(cardId, state);
			const run = async () => {
				do {
					state.trailing = false;
					try {
						const result = await api.getMessageThread(workspaceId, cardId);
						if (generation.current === current)
							callbacks.current.upsert(result.thread);
					} catch (error) {
						if (
							generation.current === current &&
							(error as { status?: number })?.status === 404
						)
							callbacks.current.remove(cardId);
					}
				} while (generation.current === current && state.trailing);
				state.running = false;
				requests.current.delete(cardId);
			};
			void run();
		};
		const offCard = args.subscribeCardEvents((event) => {
			if (
				event.type === "comment.created" &&
				(event.workspaceId === undefined || event.workspaceId === workspaceId)
			)
				fetchCard(event.cardId);
		});
		const offCreated = args.subscribeCreated((event) => {
			if (event.cardId !== null && COMMENT_TYPES.has(event.type))
				fetchCard(event.cardId, true);
		});
		return () => {
			offCard();
			offCreated();
		};
	}, [args.workspaceId, args.subscribeCardEvents, args.subscribeCreated]);
}
