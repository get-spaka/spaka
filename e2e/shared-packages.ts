// Vitest's global setup for the whole-app checks (Q818): what they install from
// npm is fetched once, before the first of them, into .cache/e2e-packages/:
// Spaka's pnpm (ADR 0013), its Rolldown, and the packages of every template, as
// their lockfiles have them. pnpm then installs them without asking npm, so a
// registry that does not answer for a minute fails no check. CI keeps the
// folder from one run to the next.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ensurePnpm, type PnpmFolders, pnpmFolders, runPnpm } from "../apps/desktop/src/main/packages/pnpm.ts";
import { ensureRolldown } from "../apps/desktop/src/main/packages/rolldown.ts";

const root = join(import.meta.dirname, "..");
const templates = join(root, "apps/desktop/templates");
const sources = join(root, "apps/desktop/src/main/packages");
/** A data folder as the app's, which the checks' apps take their pnpm, its store and its cache from (app.ts). */
export const SHARED = join(root, ".cache/e2e-packages");
const DONE = join(SHARED, "prepared.txt");

const lockfiles = () =>
  readdirSync(templates)
    .map((id) => join(templates, id, "pnpm-lock.yaml"))
    .filter((file) => existsSync(file));

/** What the folder holds once prepared: it's made again when one of these changes. */
function wanted(): string {
  const hash = createHash("sha256").update(`${process.platform}-${process.arch}`);
  for (const file of [join(sources, "pnpm.json"), join(sources, "rolldown/pnpm-lock.yaml"), ...lockfiles()])
    hash.update("\0").update(readFileSync(file));
  return hash.digest("hex");
}

/** Done again when npm does not answer, a little later each time. */
async function insist<T>(work: () => Promise<T>): Promise<T> {
  for (let tried = 1; ; tried++)
    try {
      return await work();
    } catch (error) {
      if (tried === 4) throw error;
      await new Promise((r) => setTimeout(r, tried * 5000));
    }
}

async function install(folders: PnpmFolders, lockfile: string, scratch: string) {
  const site = join(mkdtempSync(join(scratch, "site-")), "site");
  mkdirSync(site);
  for (const name of ["package.json", "pnpm-lock.yaml"]) cpSync(join(dirname(lockfile), name), join(site, name));
  const run = await runPnpm("install", [], {
    program: folders.program,
    projectDir: site,
    folders,
    nodeBinDir: dirname(process.execPath),
    timeoutMs: 120_000,
  });
  if (!run.ok) throw new Error(`${lockfile}: ${run.report.errors.map((e) => e.message).join(" ") || "pnpm stopped"}`);
}

export default async function setup() {
  const now = wanted();
  if (existsSync(DONE) && readFileSync(DONE, "utf8") === now) return;
  const started = Date.now();
  const folders = pnpmFolders(SHARED);
  const scratch = mkdtempSync(join(tmpdir(), "spaka-e2e-packages-"));
  try {
    rmSync(DONE, { force: true });
    await insist(() => ensurePnpm(folders));
    await insist(() => ensureRolldown({ folders, nodeBinDir: dirname(process.execPath) }));
    for (const lockfile of lockfiles()) await insist(() => install(folders, lockfile, scratch));
    writeFileSync(DONE, now);
    console.log(`The checks' packages fetched from npm in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (error) {
    // The checks that install nothing still run; the others say what they miss.
    console.warn(`The checks' packages could not be fetched: ${(error as Error).message}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
