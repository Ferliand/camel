// @vitest-environment node
import { describe, expect, it } from "vitest";
import { workspaceInitials } from "./workspaceSwitcher";

describe("workspaceInitials", () => {
	it("keeps letter, digit, and question-mark prefixes and drops the rest", () => {
		expect(workspaceInitials("Camel")).toBe("CA");
		expect(workspaceInitials("Team 2")).toBe("T2");
		expect(workspaceInitials("Tester 284's Workspace")).toBe("T2");
		expect(workspaceInitials("")).toBe("?");
		expect(workspaceInitials("ß")).toBe("SS");
		expect(workspaceInitials("A!")).toBe("A");
		expect(workspaceInitials("-")).toBe("?");
		expect(workspaceInitials("ßx")).toBe("SS");
		expect(workspaceInitials("ß team")).toBe("SS");
	});
});
