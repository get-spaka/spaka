import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SiteBundle } from "@spaka/builder";
import { afterEach, beforeEach, expect, test } from "vitest";
import { exportFolder, folderPlace, folderService, MARKER } from "./folder";
import { manifestPrint } from "./service";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "spaka-folder-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** A bundle of these files, built in its own folder. */
const bundle = (files: Record<string, string>): SiteBundle => {
  const dir = join(root, `bundle-${Math.random().toString(36).slice(2)}`);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const manifest = Object.fromEntries(
    Object.keys(files).map((p) => [p, { sha256: p.length.toString(16), size: files[p]!.length, type: "text/plain" }]),
  );
  return { kind: "node", dir, files: Object.keys(files), manifest, pages: ["/"], fragments: [], warnings: [] };
};

test("a folder of the maker's is never written into: a new folder inside it, named after the website", () => {
  const chosen = join(root, "Desktop");
  mkdirSync(chosen);
  writeFileSync(join(chosen, "notes.txt"), "mine");
  expect(exportFolder(chosen, "/p/project-ab12", "Chez Margot")).toBe(join(chosen, "chez-margot-site"));
  mkdirSync(join(chosen, "chez-margot-site"));
  writeFileSync(join(chosen, "chez-margot-site", "x"), "");
  expect(exportFolder(chosen, "/p/project-ab12", "Chez Margot")).toBe(join(chosen, "chez-margot-site-2"));
  // An empty folder, or one holding an earlier export, is used as it is.
  const empty = join(root, "empty");
  mkdirSync(empty);
  expect(folderPlace(empty, "/p", "Chez Margot")).toEqual({ service: "folder", id: empty });
});

test("puts the bundle in the folder, replacing an earlier export, keeping what running and deploying it made", async () => {
  const folder = join(root, "site");
  const first = await folderService.deploy(bundle({ "index.html": "one", "old/page.html": "gone soon" }), {
    service: "folder",
    id: folder,
  });
  expect(readFileSync(join(folder, MARKER), "utf8")).toContain("exported by Spaka");
  mkdirSync(join(folder, "data"));
  writeFileSync(join(folder, "data", "data.sqlite"), "records");
  writeFileSync(join(folder, ".env"), "SPAKA_DOMAIN=example.com\n");
  writeFileSync(join(folder, "wrangler.jsonc"), '{"d1_databases":[{"database_id":"0f2c"}]}');
  // What the next build keeps is read before it replaces anything (Q556).
  expect(await folderService.earlier({ service: "folder", id: folder })).toEqual({
    env: "SPAKA_DOMAIN=example.com\n",
    wranglerConfig: '{"d1_databases":[{"database_id":"0f2c"}]}',
  });
  const progress: string[] = [];
  const next = bundle({ "index.html": "two", "public/a.css": "css" });
  const second = await folderService.deploy(
    next,
    { service: "folder", id: folder },
    { onProgress: (done, total) => progress.push(`${done}/${total}`) },
  );
  expect(progress).toEqual(["0/2", "1/2", "2/2"]);
  expect(readFileSync(join(folder, "index.html"), "utf8")).toBe("two");
  expect(readFileSync(join(folder, "public/a.css"), "utf8")).toBe("css");
  expect(existsSync(join(folder, "old"))).toBe(false);
  expect(existsSync(join(folder, ".env"))).toBe(false);
  expect(readFileSync(join(folder, "data", "data.sqlite"), "utf8")).toBe("records");
  expect(second.manifest).toBe(manifestPrint(next.manifest));
  expect(second.manifest).not.toBe(first.manifest);
  expect(second.place).toEqual({ service: "folder", id: folder });
});

test("a folder that is not an export leaves nothing to keep", async () => {
  const folder = join(root, "plain");
  mkdirSync(folder);
  writeFileSync(join(folder, ".env"), "SECRET=mine\n");
  expect(await folderService.earlier({ service: "folder", id: folder })).toEqual({});
});

test("one fingerprint for a manifest, whatever the order of its files", () => {
  const a = { "a.html": { sha256: "1", size: 1, type: "t" }, "b.css": { sha256: "2", size: 1, type: "t" } };
  const b = { "b.css": { sha256: "2", size: 1, type: "t" }, "a.html": { sha256: "1", size: 1, type: "t" } };
  expect(manifestPrint(a)).toBe(manifestPrint(b));
  expect(manifestPrint(a)).not.toBe(manifestPrint({ ...a, "a.html": { sha256: "3", size: 1, type: "t" } }));
});
