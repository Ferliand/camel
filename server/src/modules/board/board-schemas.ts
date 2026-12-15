import { z } from "zod";
import { positiveIdParam } from "../../validators/schemas.js";

export const cardIdParam = positiveIdParam("invalid card id");
export const columnIdParam = positiveIdParam("invalid column id");

export const COLUMN_STATUS_ROLE_MESSAGE =
	"statusRole must be backlog, todo, or in_progress";

/** A Board column's configured status role (#284); Done uses `isDone`. */
export const columnStatusRoleSchema = z.enum(
	["backlog", "todo", "in_progress"],
	{
		error: COLUMN_STATUS_ROLE_MESSAGE,
	},
);
