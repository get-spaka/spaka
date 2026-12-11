// Spaka's own copy of Google's Antigravity CLI (Q800): never the maker's
// `agy`. The version is pinned in antigravity-cli.json with each system's
// archive, from Google's releases of google-antigravity/antigravity-cli, and
// its sha256. Spaka downloads it the first time an Antigravity session needs
// it, into its data, and keeps it across launches. It is checked twice: the
// archive's sha256 against the pin, and on macOS the program's signature by
// Google's team. A copy half there is never used: it is written beside its
// folder, then moved there whole.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import pinned from "./antigravity-cli.json";

export const AGY_VERSION = pinned.version;

export type Pinned = { url: string; sha256: string; size: number };

/** The archive of the pinned version for a system, or undefined when Google makes none. */
export function pinnedFor(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): Pinned | undefined {
  return (pinned.platforms as Record<string, Pinned>)[`${platform}-${arch}`];
}

/** Where Spaka keeps its copy of the CLI, in its data folder: one folder per version. */
export function agyProgram(dataDir: string, platform: NodeJS.Platform = process.platform): string {
  return join(dataDir, "tools", `antigravity-${AGY_VERSION}`, platform === "win32" ? "antigravity.exe" : "antigravity");
}

/** How far the first download is, for the screens (slice 8). */
export type AgyDownload = { received: number; total: number };

export type AgyOptions = {
  fetch?: typeof fetch;
  platform?: NodeJS.Platform;
  arch?: string;
  /** The archive to take, instead of the pin's for the system (tests). */
  pin?: Pinned;
  onProgress?: (progress: AgyDownload) => void;
  /**
   * This caller no longer waits: the download stops once no caller waits for it
   * (a sign-in cancelled while a website's session still waits lets it go on).
   */
  signal?: AbortSignal;
  /** Unpacks the archive into a folder: the system's `tar`, which reads Windows' zip too. */
  unpack?: (archive: string, into: string) => Promise<void>;
  /** On macOS, whether the program is validly signed by Google's team. */
  signedByGoogle?: (program: string) => Promise<boolean>;
};

type Pending = { done: Promise<string>; stop: AbortController; waiting: number };
const downloads = new Map<string, Pending>();

/** Spaka's copy of the CLI, downloaded and checked if it is not there yet; its path. */
export function ensureAgy(dataDir: string, options: AgyOptions = {}): Promise<string> {
  const program = agyProgram(dataDir, options.platform);
  if (existsSync(program)) return Promise.resolve(program);
  const { signal } = options;
  if (signal?.aborted) return Promise.reject(stopped());
  let pending = downloads.get(program);
  if (!pending) {
    const stop = new AbortController();
    const made: Pending = {
      done: download(program, options, stop.signal).finally(() => {
        if (downloads.get(program) === made) downloads.delete(program);
      }),
      stop,
      waiting: 0,
    };
    pending = made;
    downloads.set(program, pending);
  }
  const mine = pending;
  mine.waiting++;
  if (!signal) return mine.done;
  return new Promise((resolve, reject) => {
    const leave = () => {
      reject(stopped());
      // The last one waiting gone, the download stops; the next call starts another.
      if (--mine.waiting === 0) {
        mine.stop.abort();
        if (downloads.get(program) === mine) downloads.delete(program);
      }
    };
    signal.addEventListener("abort", leave, { once: true });
    mine.done.then(resolve, reject).finally(() => signal.removeEventListener("abort", leave));
  });
}

const stopped = () => Object.assign(new Error("The Antigravity CLI's download was stopped."), { name: "AbortError" });

async function download(program: string, options: AgyOptions, signal: AbortSignal): Promise<string> {
  const { fetch: get = fetch, platform = process.platform, arch = process.arch } = options;
  const pin = options.pin ?? pinnedFor(platform, arch);
  if (!pin) throw new Error(`Google makes no Antigravity CLI for this system (${platform}-${arch}).`);
  const dir = dirname(program);
  sweepPartials(dir);
  const partial = `${dir}.partial-${process.pid}-${Date.now()}`;
  mkdirSync(partial, { recursive: true });
  try {
    const archive = join(partial, pin.url.endsWith(".zip") ? "agy.zip" : "agy.tar.gz");
    const sha256 = await fetchTo(get, pin, archive, options.onProgress, signal);
    signal.throwIfAborted();
    if (sha256 !== pin.sha256)
      throw new Error(
        `The Antigravity CLI downloaded from ${pin.url} is not the one this release of Spaka expects: it was not kept.`,
      );
    // The tar of the system Spaka runs on, whichever system's archive it is.
    await (options.unpack ?? ((a, into) => untar(a, into, process.platform)))(archive, partial);
    rmSync(archive, { force: true });
    const name = platform === "win32" ? "antigravity.exe" : "antigravity";
    if (!existsSync(join(partial, name))) throw new Error(`${pin.url} holds no ${name}.`);
    if (platform === "darwin" && !(await (options.signedByGoogle ?? signedByGoogle)(join(partial, name))))
      throw new Error("The Antigravity CLI downloaded is not signed by Google: it was not kept.");
    // Cancelled while it was unpacked or checked: not installed for nobody.
    signal.throwIfAborted();
    await moveInto(partial, dir, program);
    return program;
  } finally {
    rmSync(partial, { recursive: true, force: true });
  }
}

/**
 * The checked copy moved into its folder. Another download that got there
 * first left the same copy. A folder there without its program (an antivirus
 * took it) is set aside and replaced. Windows may refuse a moment while an
 * antivirus reads the new program: tried again.
 */
async function moveInto(partial: string, dir: string, program: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(partial, dir);
      return;
    } catch (error) {
      if (existsSync(program)) return;
      if (existsSync(dir)) {
        // Named as a partial download, so that a later download sweeps it if it cannot be removed now.
        const stale = `${dir}.partial-${process.pid}-stale-${Date.now()}`;
        renameSync(dir, stale);
        try {
          rmSync(stale, { recursive: true, force: true });
        } catch {}
        continue;
      }
      const code = (error as NodeJS.ErrnoException).code;
      if ((code !== "EPERM" && code !== "EBUSY" && code !== "EACCES") || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
}

/** The folders of downloads that an app quit or crashed during, with their archives: removed. */
function sweepPartials(dir: string) {
  const parent = dirname(dir);
  const prefix = `${basename(dir)}.partial-`;
  let names: string[] = [];
  try {
    names = readdirSync(parent);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const pid = Number(name.slice(prefix.length).split("-")[0]);
    // This app's own are under way (one per version, which the prefix names); another app's, if it runs.
    if (pid === process.pid || alive(pid)) continue;
    rmSync(join(parent, name), { recursive: true, force: true });
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Streams the archive to a file, telling its progress; its sha256. Larger than the pin's size, it is cut short. */
async function fetchTo(
  get: typeof fetch,
  pin: Pinned,
  file: string,
  onProgress?: (progress: AgyDownload) => void,
  signal?: AbortSignal,
): Promise<string> {
  const response = await get(pin.url, { signal });
  if (!response.ok || !response.body)
    throw new Error(`The Antigravity CLI could not be downloaded: ${pin.url} answered ${response.status}.`);
  const total = Number(response.headers.get("content-length")) || pin.size;
  const hash = createHash("sha256");
  let received = 0;
  const tap = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      received += chunk.length;
      if (received > pin.size) return done(new Error(`${pin.url} sent more than the pinned archive's size.`));
      hash.update(chunk);
      onProgress?.({ received, total });
      done(null, chunk);
    },
  });
  // An error anywhere (the connection, the disk) ends all three and rejects.
  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    tap,
    createWriteStream(file),
    { signal },
  );
  return hash.digest("hex");
}

/** The system's own tar, never one of a PATH's (Git's GNU tar reads no zip): Windows' reads its zip. */
function tarProgram(platform: NodeJS.Platform): string {
  if (platform === "win32") return join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  return platform === "darwin" ? "/usr/bin/tar" : "tar";
}

function untar(archive: string, into: string, platform: NodeJS.Platform): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile(
      tarProgram(platform),
      ["-xf", archive, "-C", into],
      { windowsHide: true, timeout: 300_000 },
      (error, _out, err) =>
        error
          ? reject(new Error(`The Antigravity CLI could not be unpacked: ${String(err).trim() || error.message}`))
          : resolve(),
    ),
  );
}

/** Whether a macOS program's signature holds and is by a certificate of Google's team, Apple's anchored. */
function signedByGoogle(program: string): Promise<boolean> {
  const requirement = `anchor apple generic and certificate leaf[subject.OU] = "${pinned.macTeam}"`;
  return new Promise((resolve) =>
    execFile("/usr/bin/codesign", ["--verify", "--strict", `-R=${requirement}`, program], (error) => resolve(!error)),
  );
}
