// Feature modules are declared side-effect-free to the bundler (issue #309).
//
// Contract for every non-test .ts/.tsx file under client/src/features/:
// importing it must do nothing except define its exports. That means no
// top-level statements that run code (listeners, registrations, globals), no
// bare imports other than CSS, and no impure top-level initializers. Pure
// factories such as createContext(), createApiRequest(), new Map() or
// `export default memo(View)` are fine, because dropping them when unused is
// harmless. scripts/feature-side-effects.test.mjs enforces the statement-level
// rules; initializer purity is a review convention.
//
// With the contract in place the bundler may omit any feature module whose
// exports are unused, e.g. UI reachable only through a barrel that api.ts
// imports for its API factory.
const FEATURE_MODULE = /\/client\/src\/features\/.+\.tsx?$/;
const NOT_SHIPPED = /\.(test|spec)\.tsx?$|\.test-support\.tsx?$|\.d\.ts$/;

export function isSideEffectFreeFeatureModule(id) {
	const path = id.split("?")[0].replaceAll("\\", "/");
	return FEATURE_MODULE.test(path) && !NOT_SHIPPED.test(path);
}
