import { defineConfig } from "vitest/config";

// CI's runners are much slower than a maker's computer, and stop at times for seconds: the limits end what is
// stuck, never what is slow (Q818). A file that fails there is run once more, from its beginning (scripts/checks.ts).
export default defineConfig({
  test: {
    name: "builder",
    include: ["src/**/*.test.ts"],
    testTimeout: process.env.CI ? 60_000 : 5000,
    hookTimeout: process.env.CI ? 60_000 : 10_000,
    globalSetup: ["../../scripts/test-temp.ts"],
  },
});
