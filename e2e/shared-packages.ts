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
  for (const file of [
    import.meta.filename,
    join(sources, "pnpm.json"),
    join(sources, "rolldown/pnpm-lock.yaml"),
    ...lockfiles(),
  ])
    hash.update("\0").update(readFileSync(file));
  return hash.digest("hex");
}

/** The longest the whole preparation lasts: it takes ten seconds when npm answers, and a job has twenty minutes. */
const MOST = 240_000;

/** Done again when npm does not answer, a little later each time, as long as `over` has not come. */
async function insist<T>(work: () => Promise<T>, over: Promise<never>): Promise<T> {
  for (let tried = 1; ; tried++)
    try {
      return await Promise.race([work(), over]);
    } catch (error) {
      if (tried === 4) throw error;
      await Promise.race([new Promise((r) => setTimeout(r, tried * 5000)), over]);
    }
}

async function install(folders: PnpmFolders, lockfile: string, scratch: string, signal: AbortSignal) {
  const site = join(mkdtempSync(join(scratch, "site-")), "site");
  mkdirSync(site);
  for (const name of ["package.json", "pnpm-lock.yaml"]) cpSync(join(dirname(lockfile), name), join(site, name));
  const run = await runPnpm("install", [], {
    program: folders.program,
    projectDir: site,
    folders,
    nodeBinDir: dirname(process.execPath),
    timeoutMs: 60_000,
    signal,
  });
  if (!run.ok) throw new Error(`${lockfile}: ${run.report.errors.map((e) => e.message).join(" ") || "pnpm stopped"}`);
}

/** Empties what pnpm notes of the websites it installed in, for its own cleaning: those of a run go with it. */
function forgetSites() {
  const { store } = pnpmFolders(SHARED);
  for (const version of existsSync(store) ? readdirSync(store) : [])
    try {
      rmSync(join(store, version, "projects"), { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Another run installs meanwhile: what stays there does no harm, and is not this run's failure.
    }
}

export default async function setup() {
  const now = wanted();
  // As the run ends too, before CI keeps the folder.
  if (existsSync(DONE) && readFileSync(DONE, "utf8") === now) return forgetSites;
  const started = Date.now();
  const folders = pnpmFolders(SHARED);
  const scratch = mkdtempSync(join(tmpdir(), "spaka-e2e-packages-"));
  const stopped = new AbortController();
  let limit: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<never>((_, reject) => {
    limit = setTimeout(() => {
      stopped.abort();
      reject(new Error(`npm did not give them in ${MOST / 60_000} minutes`));
    }, MOST);
  });
  over.catch(() => {});
  try {
    rmSync(DONE, { force: true });
    await insist(() => ensurePnpm(folders), over);
    await insist(() => ensureRolldown({ folders, nodeBinDir: dirname(process.execPath) }), over);
    for (const lockfile of lockfiles()) await insist(() => install(folders, lockfile, scratch, stopped.signal), over);
    forgetSites();
    writeFileSync(DONE, now);
    console.log(`The checks' packages fetched from npm in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (error) {
    // The checks that install nothing still run; the others say what they miss.
    console.warn(`The checks' packages could not be fetched: ${(error as Error).message}`);
  } finally {
    clearTimeout(limit);
    rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  return forgetSites;
}
