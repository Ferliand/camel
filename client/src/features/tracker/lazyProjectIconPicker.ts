import { lazy } from "react";

/**
 * The icon picker carries the full Lucide name map (~56 KB gzip). Import it
 * only through this lazy component so it never joins a page's static graph.
 */
export const LazyProjectIconPicker = lazy(() => import("./ProjectIconPicker"));
