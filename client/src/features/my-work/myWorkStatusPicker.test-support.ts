import { fireEvent, screen, within } from "@testing-library/react";

/** Open a row's status circle and choose Done, as a user marks work done. */
export function chooseDoneFromRow(scope: HTMLElement = document.body): void {
	fireEvent.click(within(scope).getByRole("button", { name: "Change status" }));
	fireEvent.click(screen.getByRole("menuitemradio", { name: "Done" }));
}
