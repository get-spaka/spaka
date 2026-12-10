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
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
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
  /** Unpacks the archive into a folder: the system's `tar`, which reads Windows' zip too. */
  unpack?: (archive: string, into: string) => Promise<void>;
  /** On macOS, the team that signed the program, or undefined when it is not validly signed. */
  signedBy?: (program: string) => Promise<string | undefined>;
};

const downloads = new Map<string, Promise<string>>();

/** Spaka's copy of the CLI, downloaded and checked if it is not there yet; its path. */
export function ensureAgy(dataDir: string, options: AgyOptions = {}): Promise<string> {
  const program = agyProgram(dataDir, options.platform);
  if (existsSync(program)) return Promise.resolve(program);
  let pending = downloads.get(program);
  if (!pending) {
    pending = download(program, options).finally(() => downloads.delete(program));
    downloads.set(program, pending);
  }
  return pending;
}

async function download(program: string, options: AgyOptions): Promise<string> {
  const { fetch: get = fetch, platform = process.platform, arch = process.arch } = options;
  const pin = options.pin ?? pinnedFor(platform, arch);
  if (!pin) throw new Error(`Google makes no Antigravity CLI for this system (${platform}-${arch}).`);
  const dir = dirname(program);
  const partial = `${dir}.partial-${process.pid}-${Date.now()}`;
  mkdirSync(partial, { recursive: true });
  try {
    const archive = join(partial, pin.url.endsWith(".zip") ? "agy.zip" : "agy.tar.gz");
    const sha256 = await fetchTo(get, pin, archive, options.onProgress);
    if (sha256 !== pin.sha256)
      throw new Error(
        `The Antigravity CLI downloaded from ${pin.url} is not the one this release of Spaka expects: it was not kept.`,
      );
    await (options.unpack ?? untar)(archive, partial);
    rmSync(archive, { force: true });
    const name = platform === "win32" ? "antigravity.exe" : "antigravity";
    if (!existsSync(join(partial, name))) throw new Error(`${pin.url} holds no ${name}.`);
    if (platform === "darwin") {
      const team = await (options.signedBy ?? codesignTeam)(join(partial, name));
      if (team !== pinned.macTeam)
        throw new Error("The Antigravity CLI downloaded is not signed by Google: it was not kept.");
    }
    try {
      renameSync(partial, dir);
    } catch (error) {
      // Another download got there first: its copy is the same.
      if (!existsSync(program)) throw error;
    }
    return program;
  } finally {
    rmSync(partial, { recursive: true, force: true });
  }
}

/** Streams the archive to a file, telling its progress; its sha256. */
async function fetchTo(
  get: typeof fetch,
  pin: Pinned,
  file: string,
  onProgress?: (progress: AgyDownload) => void,
): Promise<string> {
  const response = await get(pin.url);
  if (!response.ok || !response.body)
    throw new Error(`The Antigravity CLI could not be downloaded: ${pin.url} answered ${response.status}.`);
  const total = Number(response.headers.get("content-length")) || pin.size;
  const hash = createHash("sha256");
  const out = createWriteStream(file);
  let received = 0;
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      received += value.length;
      if (!out.write(value)) await new Promise((resolve) => out.once("drain", resolve));
      onProgress?.({ received, total });
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      out.end((error?: Error | null) => (error ? reject(error) : resolve())),
    );
  }
  return hash.digest("hex");
}

function untar(archive: string, into: string): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile("tar", ["-xf", archive, "-C", into], { windowsHide: true, timeout: 300_000 }, (error, _out, err) =>
      error
        ? reject(new Error(`The Antigravity CLI could not be unpacked: ${String(err).trim() || error.message}`))
        : resolve(),
    ),
  );
}

/** The team that signed a macOS program, if its signature holds. */
function codesignTeam(program: string): Promise<string | undefined> {
  return new Promise((resolve) =>
    execFile("/usr/bin/codesign", ["--verify", "--strict", program], (error) => {
      if (error) return resolve(undefined);
      execFile("/usr/bin/codesign", ["-dv", program], (failed, _out, err) =>
        resolve(failed ? undefined : /^TeamIdentifier=(\S+)$/m.exec(String(err))?.[1]),
      );
    }),
  );
}
