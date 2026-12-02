import { defineProject } from "vitest/config";

// The site's unit tests: what its pages are made of, not the pages themselves.
export default defineProject({ test: { name: "site", include: ["src/**/*.test.ts"] } });
