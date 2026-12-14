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
  build: {
    rollupOptions: {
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
