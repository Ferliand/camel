// Packages Vitest pre-bundles for jsdom suites (issue #317). Importing them
// per test file was the largest share of client import time.
//
// Rule: never list a package that any test mocks with vi.mock (a pre-bundled
// module cannot be replaced by a mock factory). The Testing Library pair and
// the React entry points stay together so tests and libraries share one copy.
// scripts/client-deps-optimizer.test.mjs enforces both.
export const OPTIMIZER_INCLUDE = [
	"react",
	"react/jsx-runtime",
	"react/jsx-dev-runtime",
	"react-dom",
	"react-dom/client",
	"react-dom/test-utils",
	"@testing-library/react",
	"@testing-library/dom",
	"lucide-react",
	"date-fns",
];
