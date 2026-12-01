// How a website was last published on this machine (publish.json, in the
// project's data of Spaka's): the way chosen, each way's folder, and the last
// deployment. It replaces export.json, read once and removed.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Deployment } from "./services/service";

export type PublishState = {
  /** The builder last used: "static", "node", "cloudflare". */
  way?: string;
  /** Each way's folder, for the folder service. */
  folders: Record<string, string>;
  /** The folder of each hosting service the maker followed the steps of, for its update (Q583). */
  hosts?: Record<string, string>;
  /**
   * The last bundle put online, with the way it was built and the files it
   * was built from (path → content hash, as the history keeps them), against
   * which the changes not online yet are counted (Q591).
   */
  deployment?: Deployment & { way: string; files?: Record<string, string> };
};

const FILE = "publish.json";
const OLD = "export.json";

export function readPublishState(dataDir: string): PublishState {
  const read = (file: string) => {
    try {
      return JSON.parse(readFileSync(join(dataDir, file), "utf8"));
    } catch {
      return undefined;
    }
  };
  const raw = read(FILE);
  if (raw && typeof raw === "object")
    return {
      ...(typeof raw.way === "string" ? { way: raw.way } : {}),
      folders: raw.folders && typeof raw.folders === "object" ? raw.folders : {},
      ...(raw.hosts && typeof raw.hosts === "object" ? { hosts: raw.hosts } : {}),
      ...(raw.deployment && typeof raw.deployment === "object" ? { deployment: raw.deployment } : {}),
    };
  // export.json: { builder, folders }, and before that { folder } for the static export alone.
  const old = read(OLD) ?? {};
  return {
    ...(typeof old.builder === "string" ? { way: old.builder } : {}),
    folders: { ...(old.folder ? { static: old.folder } : {}), ...(old.folders ?? {}) },
  };
}

export function writePublishState(dataDir: string, state: PublishState) {
  writeFileSync(join(dataDir, FILE), JSON.stringify(state));
  if (existsSync(join(dataDir, OLD))) rmSync(join(dataDir, OLD), { force: true });
}
