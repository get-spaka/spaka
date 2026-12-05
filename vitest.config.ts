import { defineConfig } from "vitest/config";

// Unit tests of every package. The checks that drive the whole app live in e2e/.
export default defineConfig({
  test: {
    projects: ["packages/*", "apps/desktop", "apps/site", "scripts"],
    // The run's temporary files go in a folder of its own, removed at its end (Q563).
    globalSetup: ["./scripts/test-temp.ts"],
  },
});
