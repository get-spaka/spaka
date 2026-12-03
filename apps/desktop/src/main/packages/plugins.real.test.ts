// One of Spaka's plugins added for real (ADR 0020): @get-spaka/hello, as
// get-spaka/plugins' CI published it, with provenance, read by Spaka's rules
// from npm's registry and installed by Spaka's own pnpm, which downloads
// itself first (about 25 MB). Taken at once, whatever its age (Q657), without
// asking the maker anything; its field and note then read from node_modules,
// and its module greets. Run only when asked, since it needs the network:
//
//   SPAKA_REAL_PNPM=1 pnpm exec vitest run src/main/packages/plugins.real.test.ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import { nodeLauncher } from "../agent/confinement";
import { type AskMaker, Packages } from "./packages";
import { installedPlugin, pluginAddedText } from "./plugins";
import { pnpmFolders } from "./pnpm";

const real = process.env.SPAKA_REAL_PNPM === "1";
let data: string;
let project: string;
beforeAll(() => {
  data = mkdtempSync(join(tmpdir(), "spaka-plugin-data-"));
  project = mkdtempSync(join(tmpdir(), "spaka-plugin-site-"));
});
afterAll(() => {
  rmSync(data, { recursive: true, force: true });
  rmSync(project, { recursive: true, force: true });
});

const never: AskMaker = async () => {
  throw new Error("Spaka asked the maker about one of its own plugins.");
};

test.runIf(real)(
  "@get-spaka/hello from npm's registry: installed at once by Spaka's pnpm, read as a plugin, and it greets",
  async () => {
    const packages = new Packages({ folders: pnpmFolders(data), nodeBinDir: nodeLauncher(data).binDir });
    const told: string[] = [];
    const answer = await packages.add(project, "@get-spaka/hello", undefined, never, undefined, async (plugin) => {
      const text = pluginAddedText(plugin, { HELLO_GREETING: false });
      told.push(text);
      return text;
    });
    expect(answer).toMatch(
      /^Installed @get-spaka\/hello \d+\.\d+\.\d+ \(MIT\) in the website's node_modules, published with provenance from https:\/\/github\.com\/get-spaka\/plugins/,
    );
    expect(told).toHaveLength(1);
    expect(answer).toContain("@get-spaka/hello is one of Spaka's plugins:");
    const plugin = installedPlugin(project, "@get-spaka/hello");
    expect(plugin).toMatchObject({
      name: "@get-spaka/hello",
      secrets: [expect.objectContaining({ name: "HELLO_GREETING" })],
    });
    expect(plugin?.note).toMatch(/greet/);
    const hello = await import(
      pathToFileURL(join(project, "node_modules", "@get-spaka", "hello", "dist", "index.js")).href
    );
    expect(hello.greet("Lyon", { HELLO_GREETING: "Bonjour" })).toBe("Bonjour, Lyon!");
    expect(packages.list(project)).toEqual([
      expect.objectContaining({ name: "@get-spaka/hello", plugin: expect.objectContaining({ gives: plugin?.gives }) }),
    ]);
  },
  180_000,
);
