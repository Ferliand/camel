import { positiveIdParam } from "../../validators/schemas.js";

export const cardIdParam = positiveIdParam("invalid card id");
export const columnIdParam = positiveIdParam("invalid column id");

export {
	COLUMN_STATUS_ROLE_MESSAGE,
	columnStatusRoleSchema,
} from "../../validators/column.js";
