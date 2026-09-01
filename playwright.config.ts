import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  // Les tests partagent la base SQLite dev (via le serveur) : les écritures
  // concurrentes provoquent des « database is locked ». L'exécution
  // séquentielle garantit la stabilité (même décision que pour Vitest).
  fullyParallel: false,
  workers: 1,
  globalSetup: "./e2e/global-setup.ts",
  timeout: 30000,
  expect: { timeout: 15000 },
  reporter: "list",
  use: {
    baseURL: "http://localhost:3100",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});