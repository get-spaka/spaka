import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { AGY_VERSION, type AgyDownload, agyProgram, ensureAgy, type Pinned, pinnedFor } from "./antigravity-cli";

let dir: string;
let archive: Buffer;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-agy-"));
  const src = join(dir, "src");
  mkdirSync(src);
  writeFileSync(join(src, "antigravity"), "#!/bin/sh\necho agy\n");
  execFileSync("tar", ["-czf", join(dir, "agy.tar.gz"), "-C", src, "antigravity"]);
  archive = readFileSync(join(dir, "agy.tar.gz"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const URL = "https://example.test/agy_cli_mac_arm64.tar.gz";
/** A fetch that serves the archive in pieces; `cut` ends it early with an error. */
const serve =
  (bytes: Buffer, { cut = false } = {}) =>
  async () =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(bytes.subarray(0, 100)));
          if (cut) return c.error(new Error("connection reset"));
          c.enqueue(new Uint8Array(bytes.subarray(100)));
          c.close();
        },
      }),
      { headers: { "content-length": String(bytes.length) } },
    );
const data = () => join(dir, "data");
const linux = { platform: "linux" as const, arch: "x64" };

test("the pin: a version, and each system's archive from Google's releases with its sha256", () => {
  expect(AGY_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  for (const [platform, arch] of [
    ["darwin", "arm64"],
    ["darwin", "x64"],
    ["win32", "x64"],
    ["win32", "arm64"],
    ["linux", "x64"],
  ] as const) {
    const pin = pinnedFor(platform, arch);
    expect(pin?.url).toMatch(
      new RegExp(`^https://github\\.com/google-antigravity/antigravity-cli/releases/download/${AGY_VERSION}/agy_cli_`),
    );
    expect(pin?.sha256).toMatch(/^[0-9a-f]{64}$/);
  }
  expect(pinnedFor("freebsd", "x64")).toBeUndefined();
  expect(agyProgram("/d", "win32")).toMatch(/antigravity-\d+\.\d+\.\d+[/\\]antigravity\.exe$/);
});

test("downloaded once, checked, kept: its progress told; a second call finds it", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  const progress: AgyDownload[] = [];
  let fetched = 0;
  const get = async () => {
    fetched++;
    return serve(archive)();
  };
  const program = await ensureAgy(data(), {
    ...linux,
    pin,
    fetch: get as typeof fetch,
    onProgress: (p) => progress.push(p),
  });
  expect(program).toBe(agyProgram(data(), "linux"));
  expect(readFileSync(program, "utf8")).toContain("echo agy");
  expect(progress.at(-1)).toEqual({ received: archive.length, total: archive.length });
  expect(await ensureAgy(data(), { ...linux, pin, fetch: get as typeof fetch })).toBe(program);
  expect(fetched).toBe(1);
  // Nothing left beside it.
  expect(readdirSync(join(data(), "tools"))).toEqual([`antigravity-${AGY_VERSION}`]);
});

test("an archive whose sha256 is not the pin's is refused and not kept", async () => {
  const pin: Pinned = { url: URL, sha256: "0".repeat(64), size: archive.length };
  await expect(ensureAgy(data(), { ...linux, pin, fetch: serve(archive) as typeof fetch })).rejects.toThrow(
    "is not the one this release of Spaka expects",
  );
  expect(existsSync(agyProgram(data(), "linux"))).toBe(false);
  expect(readdirSync(join(data(), "tools"))).toEqual([]);
});

test("a download cut halfway leaves nothing, and the next try starts again", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  await expect(
    ensureAgy(data(), { ...linux, pin, fetch: serve(archive, { cut: true }) as typeof fetch }),
  ).rejects.toThrow("connection reset");
  expect(readdirSync(join(data(), "tools"))).toEqual([]);
  expect(await ensureAgy(data(), { ...linux, pin, fetch: serve(archive) as typeof fetch })).toBe(
    agyProgram(data(), "linux"),
  );
});

test("on macOS, a program not signed by Google's team is refused", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  const mac = { platform: "darwin" as const, arch: "arm64", pin, fetch: serve(archive) as typeof fetch };
  await expect(ensureAgy(data(), { ...mac, signedByGoogle: async () => false })).rejects.toThrow(
    "not signed by Google",
  );
  expect(existsSync(agyProgram(data(), "darwin"))).toBe(false);
  expect(await ensureAgy(data(), { ...mac, signedByGoogle: async () => true })).toBe(agyProgram(data(), "darwin"));
});

test("an answer other than 200 says so", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  const get = async () => new Response("no", { status: 404 });
  await expect(ensureAgy(data(), { ...linux, pin, fetch: get as typeof fetch })).rejects.toThrow("answered 404");
});

test("Google makes none for this system: said plainly", async () => {
  await expect(ensureAgy(data(), { platform: "freebsd", arch: "x64" })).rejects.toThrow(
    "no Antigravity CLI for this system",
  );
});

test("a file that cannot be written mid-download rejects at once, and the next try starts again", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  // The fetch makes a folder where the archive is to be written: writing it fails (EISDIR).
  const blocking = async () => {
    const tools = join(data(), "tools");
    const partial = readdirSync(tools).find((n) => n.includes(".partial-"));
    if (partial) mkdirSync(join(tools, partial, "agy.tar.gz"));
    return serve(archive)();
  };
  await expect(ensureAgy(data(), { ...linux, pin, fetch: blocking as typeof fetch })).rejects.toThrow();
  expect(await ensureAgy(data(), { ...linux, pin, fetch: serve(archive) as typeof fetch })).toBe(
    agyProgram(data(), "linux"),
  );
});

test("a body larger than the pinned archive is cut short", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length - 1 };
  await expect(ensureAgy(data(), { ...linux, pin, fetch: serve(archive) as typeof fetch })).rejects.toThrow(
    "more than the pinned archive's size",
  );
});

test("what an app that quit mid-download left is swept; a folder without its program is replaced", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  const tools = join(data(), "tools");
  // A process id that cannot be running.
  const left = join(tools, `antigravity-${AGY_VERSION}.partial-999999999-1`);
  mkdirSync(left, { recursive: true });
  writeFileSync(join(left, "agy.tar.gz"), "half");
  // Its folder there, its program taken away, something else left in it.
  mkdirSync(join(tools, `antigravity-${AGY_VERSION}`), { recursive: true });
  writeFileSync(join(tools, `antigravity-${AGY_VERSION}`, "keep.txt"), "");
  const program = await ensureAgy(data(), { ...linux, pin, fetch: serve(archive) as typeof fetch });
  expect(readFileSync(program, "utf8")).toContain("echo agy");
  expect(readdirSync(tools)).toEqual([`antigravity-${AGY_VERSION}`]);
});

/** A fetch that sends the first piece, then waits for `go` (or the caller's abort). */
const stalled = (bytes: Buffer) => {
  let go: () => void = () => {};
  let seen: AbortSignal | undefined;
  const get = async (_url: string, init?: { signal?: AbortSignal }) => {
    seen = init?.signal;
    return new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(bytes.subarray(0, 100)));
          go = () => {
            c.enqueue(new Uint8Array(bytes.subarray(100)));
            c.close();
          };
          seen?.addEventListener("abort", () => c.error(seen?.reason));
        },
      }),
      { headers: { "content-length": String(bytes.length) } },
    );
  };
  return { get: get as unknown as typeof fetch, go: () => go(), aborted: () => !!seen?.aborted };
};

test("a sign-in cancelled mid-download stops it when nothing else waits, and the next try starts again", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  const s = stalled(archive);
  const stop = new AbortController();
  let told = false;
  const waiting = ensureAgy(data(), {
    ...linux,
    pin,
    fetch: s.get,
    signal: stop.signal,
    onProgress: () => {
      told = true;
    },
  });
  await expect.poll(() => told).toBe(true);
  stop.abort();
  await expect(waiting).rejects.toThrow("stopped");
  await expect.poll(() => s.aborted()).toBe(true);
  expect(existsSync(agyProgram(data(), "linux"))).toBe(false);
  expect(await ensureAgy(data(), { ...linux, pin, fetch: serve(archive) as typeof fetch })).toBe(
    agyProgram(data(), "linux"),
  );
});

test("a sign-in cancelled while a session still waits for the download lets it go on", async () => {
  const pin: Pinned = { url: URL, sha256: sha(archive), size: archive.length };
  const s = stalled(archive);
  const stop = new AbortController();
  let told = false;
  const signingIn = ensureAgy(data(), {
    ...linux,
    pin,
    fetch: s.get,
    signal: stop.signal,
    onProgress: () => {
      told = true;
    },
  });
  const session = ensureAgy(data(), { ...linux, pin, fetch: s.get });
  await expect.poll(() => told).toBe(true);
  stop.abort();
  await expect(signingIn).rejects.toThrow("stopped");
  expect(s.aborted()).toBe(false);
  s.go();
  expect(await session).toBe(agyProgram(data(), "linux"));
});
