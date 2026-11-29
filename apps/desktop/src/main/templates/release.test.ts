// The catalogue of a GitHub release of the templates (format 1, Q250, Q368),
// read only to take up v17's files at templates.spaka.app (Q560): what it
// trusts of a release's catalogue.
import { describe, expect, test } from "vitest";
import { type CatalogueEntry, parseCatalogue } from "./release";

const entry = (id: string, version: string, extra: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  id,
  version,
  name: "Reel",
  description: "A creative studio's site, its work scrolling sideways.",
  category: "portfolio",
  tags: [],
  author: { name: "Spaka" },
  licence: "MIT",
  zip: { file: `${id}-${version}.zip`, sha256: "a".repeat(64), size: 1 },
  cover: `${id}-${version}-cover.webp`,
  ...extra,
});

describe("a release's catalogue", () => {
  test("of another format, or with an entry whose files leave the release, not read", () => {
    expect(parseCatalogue(JSON.stringify({ format: 2, templates: [] }))).toBeUndefined();
    const read = parseCatalogue(
      JSON.stringify({
        format: 1,
        release: "v17",
        templates: [
          entry("beacon", "1.2.0", { zip: { file: "../../beacon.zip", sha256: "a".repeat(64), size: 1 } }),
          entry("reel", "1.2.0", { cover: "/etc/x" }),
        ],
        earlier: [],
      }),
    );
    expect(read?.templates.map((t) => t.id)).toEqual(["reel"]);
    expect(read?.templates[0]?.cover).toBeUndefined();
  });

  test("before Q368, read with no earlier versions; an earlier one with an unsafe release, not trusted", () => {
    const v17 = { format: 1, release: "v17", templates: [entry("aspect", "1.2.0", { app: "0.2.0" })] };
    expect(parseCatalogue(JSON.stringify(v17))?.earlier).toEqual([]);
    const read = parseCatalogue(
      JSON.stringify({
        ...v17,
        earlier: [
          { ...entry("aspect", "1.0.0"), release: "../v8" },
          { ...entry("aspect", "0.9.0"), release: "v16" },
        ],
      }),
    );
    expect(read?.earlier.map((t) => `${t.version} ${t.release}`)).toEqual(["0.9.0 v16"]);
  });
});
