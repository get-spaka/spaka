// The folder on this computer (ADR 0018): the hosting service every kind of
// bundle can go to, which the maker puts online themselves (Q531). What an
// export was before: the folder the maker picks, never overwriting anything of
// theirs, a new export replacing the one before.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { slug } from "../../projects";
import { type Earlier, type HostingService, manifestPrint, type Place } from "./service";

/** Marks a folder as an export of Spaka's, which a new export may replace. */
export const MARKER = ".spaka-export";

/**
 * What a new export keeps of the one it replaces: what a server keeps (its
 * SQLite records, run on this machine), what installing and deploying made,
 * and the Worker's configuration, which holds the database's id.
 */
const KEPT = new Set(["data", "node_modules", ".wrangler", ".git", "wrangler.jsonc"]);

/**
 * The folder the export goes into: the chosen one when it is empty or holds a
 * previous export, else a new folder inside it, so that nothing of the
 * maker's is ever overwritten, named after the website (its folder is
 * project-<random id>, Q410).
 */
export function exportFolder(chosen: string, projectDir: string, name: string): string {
  const usable = (dir: string) =>
    !existsSync(dir) || existsSync(join(dir, MARKER)) || readdirSync(dir).filter((f) => f !== ".DS_Store").length === 0;
  if (usable(chosen)) return chosen;
  const base = `${slug(name) || basename(projectDir)}-site`;
  let folder = join(chosen, base);
  for (let n = 2; !usable(folder); n++) folder = join(chosen, `${base}-${n}`);
  return folder;
}

/** The place a folder chosen by the maker stands for. */
export function folderPlace(chosen: string, projectDir: string, name: string): Place {
  return { service: "folder", id: exportFolder(chosen, projectDir, name) };
}

export const folderService: HostingService = {
  id: "folder",
  accepts: ["static", "worker", "node"],
  async earlier(place) {
    const earlier: Earlier = {};
    if (!existsSync(join(place.id, MARKER))) return earlier;
    const read = (file: string) => {
      try {
        return readFileSync(join(place.id, file), "utf8");
      } catch {
        return undefined;
      }
    };
    const env = read(".env");
    const wranglerConfig = read("wrangler.jsonc");
    if (env !== undefined) earlier.env = env;
    if (wranglerConfig !== undefined) earlier.wranglerConfig = wranglerConfig;
    return earlier;
  },
  async deploy(bundle, place, io) {
    const folder = place.id;
    // A previous export is replaced: no page that no longer exists is left behind.
    if (existsSync(join(folder, MARKER)))
      for (const entry of readdirSync(folder))
        if (!KEPT.has(entry)) rmSync(join(folder, entry), { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    io?.onProgress?.(0, bundle.files.length);
    for (const [i, file] of bundle.files.entries()) {
      io?.signal?.throwIfAborted();
      mkdirSync(dirname(join(folder, file)), { recursive: true });
      copyFileSync(join(bundle.dir, file), join(folder, file));
      io?.onProgress?.(i + 1, bundle.files.length);
    }
    writeFileSync(join(folder, MARKER), "This folder was exported by Spaka. A new export replaces what it holds.\n");
    return { place, at: new Date().toISOString(), manifest: manifestPrint(bundle.manifest) };
  },
};
