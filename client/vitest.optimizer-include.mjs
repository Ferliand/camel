// Packages Vitest pre-bundles for jsdom suites (issue #317). Importing them
// per test file was the largest share of client import time.
//
// Rule: never list a package that any test mocks with vi.mock (a pre-bundled
// module cannot be replaced by a mock factory). The Testing Library pair and
// the React entry points stay together so tests and libraries share one copy.
// scripts/client-deps-optimizer.test.mjs enforces both.
//
// Not listed: react-markdown. Its micromark/vfile chain resolves Node entries
// under the optimizer (debug calls util.deprecate, vfile calls process.cwd on
// the browser stubs), so pre-bundling it breaks the chat and agent suites.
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
	"recharts",
	"@assistant-ui/react",
	"remark-gfm",
];
