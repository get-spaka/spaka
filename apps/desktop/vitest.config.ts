import { defineConfig } from "vitest/config";

export default defineConfig({
  // CI's runners are much slower than a maker's computer, and stop at times for seconds: the limits end what is
  // stuck, never what is slow (Q818). A file that fails there is run once more, from its beginning (scripts/checks.ts).
  test: {
    name: "desktop",
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Longer than a wait within a test (a minute at least, test-wait.ts), so that it's the wait that says what is stuck.
    testTimeout: process.env.CI ? 240_000 : 5000,
    hookTimeout: process.env.CI ? 240_000 : 10_000,
    expect: { poll: { timeout: process.env.CI ? 60_000 : 1000 } },
    globalSetup: ["../../scripts/test-temp.ts"],
  },
});
