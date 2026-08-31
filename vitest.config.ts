import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

const alias = { "@": path.resolve(__dirname, "src") };
const env = { DATABASE_URL: "file:./test.db" };

export default defineConfig({
  test: {
    globalSetup: ["./src/test/global-setup.ts"],
    // Les tests d'intégration partagent la base test.db (SQLite) et
    // nettoient les collections dans afterEach : l'exécution séquentielle
    // garantit l'isolation entre fichiers.
    fileParallelism: false,
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          env,
        },
      },
      {
        resolve: { alias },
        plugins: [react()],
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["./src/test/setup.ts"],
          env,
        },
      },
    ],
  },
});