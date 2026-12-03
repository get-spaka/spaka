import { defineConfig } from "vitest/config";

// The checks of the built site, in Chromium (checks/*.check.ts): every page,
// its links, and the download buttons with and without a published version.
// Run by the site's workflow after its build: `pnpm --filter @spaka/site check`.
export default defineConfig({
  test: {
    name: "site-checks",
    root: import.meta.dirname,
    include: ["checks/**/*.check.ts"],
    testTimeout: 60_000,
    // The download check builds the site twice.
    hookTimeout: 300_000,
    maxConcurrency: 8,
    fileParallelism: false,
    // The run's temporary files go in a folder of its own, removed at its end (Q563).
    globalSetup: ["../../scripts/test-temp.ts"],
  },
});
