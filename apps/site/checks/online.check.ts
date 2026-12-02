// What spaka.app needs before it goes online there (the plan's slice 9), run
// by the site's workflow once the repository's SPAKA_SITE_DOMAIN variable names
// the domain (SPAKA_SITE_ONLINE=1): until then the site goes only to its
// workers.dev address, and these checks wait.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { WEB_ANALYTICS_TOKEN } from "../src/site";

const LEGAL = join(import.meta.dirname, "../src/content/legal");

describe.skipIf(!process.env.SPAKA_SITE_ONLINE)("before going online at spaka.app", () => {
  test.for(["en", "fr"])("the legal notice in %s names its publisher, with nothing left to complete", (lang) => {
    const notice = readFileSync(join(LEGAL, lang, "legal.md"), "utf8");
    expect(notice).not.toMatch(/^pending:/m);
    expect(notice).not.toMatch(/\[(to be completed|à compléter)/);
  });

  test("the visits' counter has its token (Q604)", () => {
    expect(WEB_ANALYTICS_TOKEN).not.toBe("");
  });
});
