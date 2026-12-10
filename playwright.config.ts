import { defineConfig, devices } from "@playwright/test";

/**
 * By default the tests run the production build (`pnpm build` first; `pnpm
 * check` does it for you) with `next start`, which reads DATABASE_URL from
 * `.env.production.local` (the local Docker database).
 * Set PW_BASE_URL to run the same tests against a deployed site.
 */
const liveUrl = process.env.PW_BASE_URL;
const localUrl = "http://localhost:3311";

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: liveUrl ?? localUrl,
    ...devices["Pixel 7"],
    viewport: { width: 360, height: 760 },
    serviceWorkers: "allow",
    trace: "retain-on-failure",
  },
  webServer: liveUrl
    ? undefined
    : {
        command: "pnpm exec next start -p 3311",
        url: `${localUrl}/te`,
        reuseExistingServer: true,
        timeout: 300_000,
      },
});
