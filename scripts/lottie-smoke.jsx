import { createRoot } from "react-dom/client";
import LoadingCamel from "../client/src/shared/LoadingCamel";
import SuccessAnimation from "../client/src/shared/SuccessAnimation";

for (const Component of [LoadingCamel, SuccessAnimation]) {
	const container = document.createElement("div");
	document.body.append(container);
	createRoot(container).render(<Component />);
}
