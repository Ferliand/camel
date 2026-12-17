import type { Generated, Json, Timestamp } from "./types.js";

export interface TrackerPhases {
	created_at: Generated<Timestamp>;
	deleted_at: Timestamp | null;
	end_date: Timestamp | null;
	id: Generated<number>;
	name: string;
	position: number;
	project_id: number;
	start_date: Timestamp | null;
	subtitle: Generated<string>;
	updated_at: Generated<Timestamp>;
	version: Generated<number>;
}

export interface TrackerProjects {
	created_at: Generated<Timestamp>;
	deleted_at: Timestamp | null;
	end_date: Timestamp | null;
	icon: string | null;
	id: Generated<number>;
	name: string;
	position: number;
	start_date: Timestamp | null;
	updated_at: Generated<Timestamp>;
	version: Generated<number>;
	workspace_id: number;
}

export interface TrackerVocabularies {
	category: string | null;
	colour: string;
	created_at: Generated<Timestamp>;
	id: Generated<number>;
	kind: string;
	name: string;
	position: number;
	slot: "backlog" | "todo" | "in_progress" | "done" | "canceled" | null;
	workspace_id: number;
}
