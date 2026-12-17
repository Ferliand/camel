import { createRequire } from "node:module";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { isSideEffectFreeFeatureModule } from "./feature-side-effects.mjs";

// Ports are env-overridable so parallel git worktrees can each run their own
// dev stack (see scripts/worktree.sh). Defaults keep the main checkout on
// 5173 -> 3001. strictPort makes a collision fail loudly instead of silently
// moving to another port while the proxy still targets someone else's API.
const clientPort = Number(process.env.CLIENT_PORT ?? 5173);
const apiPort = Number(process.env.API_PORT ?? 3001);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // The browser UMD entry wraps the component in a second default export.
    alias: [{
      find: /^lottie-react$/,
      replacement: createRequire(import.meta.url).resolve("lottie-react/build/index.es.js"),
    }],
  },
  build: {
    // Vite 7 raised the default to Baseline Widely Available (Safari 16,
    // Chrome 107). Keep the Vite 6 'modules' targets so the upgrade does not
    // drop browsers that users could load before. cssTarget defaults to this,
    // so the lightningcss minifier lowers media range queries and oklch()
    // colors (hex plus display-p3/lab fallbacks) for the same browsers.
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
    rolldownOptions: {
      // Lets unused feature UI drop out of the entry chunk. The contract and
      // its guard live in feature-side-effects.mjs.
      treeshake: {
        moduleSideEffects: (id) => !isSideEffectFreeFeatureModule(id),
      },
    },
  },
  server: {
    port: clientPort,
    strictPort: true,
    proxy: {
      "/api": `http://localhost:${apiPort}`,
    },
  },
});
