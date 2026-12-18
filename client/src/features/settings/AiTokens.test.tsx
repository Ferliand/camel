import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { AiTokens } from "./AiTokens";

vi.mock("../../shared/apiRequest", () => ({
	createApiRequest: () => async () => [],
}));
test("only read enabled by default", async () => {
	render(<AiTokens workspaceId={1} />);
	expect(
		((await screen.findByLabelText("Read board")) as HTMLInputElement).checked,
	).toBe(true);
	expect(
		(screen.getByLabelText("Delete tasks") as HTMLInputElement).checked,
	).toBe(false);
});
