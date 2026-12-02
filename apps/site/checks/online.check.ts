// What spaka.app needs before it goes online there (the plan's slice 9): a
// legal notice with nothing left to complete (Q612). Run by the site's workflow
// once the repository's SPAKA_SITE_DOMAIN variable names the domain
// (SPAKA_SITE_ONLINE=1): until then the site goes only to its workers.dev
// address, and these checks wait. The visits' counter needs nothing here:
// Cloudflare's automatic setup adds it to the pages served at spaka.app (Q604).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const LEGAL = join(import.meta.dirname, "../src/content/legal");

describe.skipIf(!process.env.SPAKA_SITE_ONLINE)("before going online at spaka.app", () => {
  test.for(["en", "fr"])("the legal notice in %s has nothing left to complete", (lang) => {
    const notice = readFileSync(join(LEGAL, lang, "legal.md"), "utf8");
    expect(notice).not.toMatch(/^pending:/m);
    expect(notice).not.toMatch(/\[(to be completed|à compléter)/);
  });
});
