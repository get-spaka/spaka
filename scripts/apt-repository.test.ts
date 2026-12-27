// Spaka's apt repository as apt itself reads it: each check gives it a folder of
// its own for its lists, so that nothing of this system's is touched.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Bucket, folderBucket } from "../apps/desktop/src/main/templates/publish.ts";
import { publishDeb, signer, suitesOf } from "./apt-repository.ts";
import { testKey } from "./apt-test-key.ts";

test("a candidate goes to its suite, a stable version to both", () => {
  expect(suitesOf("0.3.0~rc.1")).toEqual(["candidate"]);
  expect(suitesOf("0.3.0")).toEqual(["stable", "candidate"]);
});

describe.runIf(process.platform === "linux")("the repository", () => {
  let scratch: string;
  let ours: ReturnType<typeof testKey>;
  let other: ReturnType<typeof testKey>;
  let sign: ReturnType<typeof signer>;

  beforeAll(() => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-apt-"));
    ours = testKey();
    other = testKey();
    sign = signer(ours.privateKey, ours.publicKey);
  });
  afterAll(() => {
    sign?.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  /** A small package of this version, with what tells two builds of it apart. */
  function deb(version: string, content = version, name = "spaka"): string {
    const tree = mkdtempSync(join(scratch, "deb-"));
    mkdirSync(join(tree, "DEBIAN"), { mode: 0o755 });
    writeFileSync(join(tree, "content"), content);
    writeFileSync(
      join(tree, "DEBIAN/control"),
      `Package: ${name}\nVersion: ${version}\nArchitecture: amd64\nMaintainer: Spaka <test@example.com>\nDescription: A test\n  of two lines\n`,
    );
    const file = `${tree}.deb`;
    execFileSync("dpkg-deb", ["--root-owner-group", "-b", tree, file], { stdio: "pipe" });
    return file;
  }

  /** A repository in a folder, with what was sent to it, in order. */
  function repository() {
    const dir = mkdtempSync(join(scratch, "repository-"));
    const folder = folderBucket(dir);
    const sent: string[] = [];
    const bucket: Bucket = {
      put: (path, bytes, headers) => {
        sent.push(path);
        return folder.put(path, bytes, headers);
      },
      get: folder.get,
    };
    return { dir, bucket, sent, publish: (file: string) => publishDeb(bucket, file, sign.sign) };
  }

  /** What apt has of a repository's suite: the versions it offers, or its refusal. */
  function apt(dir: string, suite: string, key = ours.publicKey) {
    const root = mkdtempSync(join(scratch, "apt-"));
    for (const folder of ["lists/partial", "cache/archives/partial", "sources.d"])
      mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, "status"), "");
    writeFileSync(join(root, "key.asc"), key);
    writeFileSync(
      join(root, "sources.d/spaka.sources"),
      `Types: deb\nURIs: file:${dir}\nSuites: ${suite}\nComponents: main\nArchitectures: amd64\nSigned-By: ${root}/key.asc\n`,
    );
    const options = [
      `Dir::State=${root}`,
      `Dir::State::status=${root}/status`,
      `Dir::Cache=${root}/cache`,
      "Dir::Etc::sourcelist=/dev/null",
      `Dir::Etc::sourceparts=${root}/sources.d`,
      `APT::Sandbox::User=${process.env.USER ?? "root"}`,
      "APT::Architecture=amd64",
      "APT::Update::Error-Mode=any",
    ].flatMap((option) => ["-o", option]);
    const run = (...args: string[]) =>
      spawnSync(args[0]!, [...options, ...args.slice(1)], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, LC_ALL: "C" },
      });
    const update = run("apt-get", "update");
    const versions = [...run("apt-cache", "madison", "spaka").stdout.matchAll(/\| *(\S+) *\|/g)].map((m) => m[1]);
    return {
      ok: update.status === 0,
      said: update.stdout + update.stderr,
      versions,
      download: () => run("apt-get", "download", "spaka"),
    };
  }

  test("apt takes the signed index and the package it announces", async () => {
    const { dir, publish } = repository();
    await publish(deb("0.3.0"));
    for (const suite of ["stable", "candidate"]) {
      const there = apt(dir, suite);
      expect(there.ok, there.said).toBe(true);
      expect(there.said).not.toMatch(/^[WE]:/m);
      expect(there.versions).toEqual(["0.3.0"]);
      const download = there.download();
      expect(download.status, download.stderr).toBe(0);
    }
  });

  test("apt refuses an index signed by another key, or changed since", async () => {
    const { dir, publish } = repository();
    await publish(deb("0.3.0"));
    const wrongKey = apt(dir, "stable", other.publicKey);
    expect(wrongKey.ok).toBe(false);
    expect(wrongKey.said).toMatch(/NO_PUBKEY|Missing key|not signed/);
    expect(wrongKey.versions).toEqual([]);

    const inRelease = join(dir, "dists/stable/InRelease");
    writeFileSync(inRelease, readFileSync(inRelease, "utf8").replace("Label: Spaka", "Label: Spoko"));
    const changed = apt(dir, "stable");
    expect(changed.ok).toBe(false);
    expect(changed.versions).toEqual([]);
  });

  test("apt refuses a package that is not the one announced", async () => {
    const { dir, publish } = repository();
    await publish(deb("0.3.0"));
    const file = join(dir, "pool/spaka_0.3.0_amd64.deb");
    const bytes = readFileSync(file);
    bytes[bytes.length - 1]! ^= 1;
    writeFileSync(file, bytes);
    expect(apt(dir, "stable").download().status).not.toBe(0);
  });

  test("a tester goes from candidate to candidate, then to the stable version; a maker sees that one alone", async () => {
    const { dir, publish } = repository();
    await publish(deb("0.3.0~rc.0"));
    await publish(deb("0.3.0~rc.1"));
    expect(apt(dir, "candidate").versions).toEqual(["0.3.0~rc.1"]);
    expect(existsSync(join(dir, "dists/stable"))).toBe(false);
    await publish(deb("0.3.0"));
    expect(apt(dir, "candidate").versions).toEqual(["0.3.0"]);
    expect(apt(dir, "stable").versions).toEqual(["0.3.0"]);
  });

  test("an older version sent again does not take a later one's place", async () => {
    const { dir, publish } = repository();
    await publish(deb("0.4.0~rc.0"));
    await publish(deb("0.3.1"));
    expect(apt(dir, "candidate").versions).toEqual(["0.4.0~rc.0"]);
    expect(apt(dir, "stable").versions).toEqual(["0.3.1"]);
  });

  test("announces nothing before it is there, and a run cut short is made again", async () => {
    const { dir, bucket, sent } = repository();
    const file = deb("0.3.0~rc.1");
    const cut: Bucket = {
      ...bucket,
      put: (path, ...rest) =>
        path.endsWith("InRelease") ? Promise.reject(new Error("cut")) : bucket.put(path, ...rest),
    };
    await expect(publishDeb(cut, file, sign.sign)).rejects.toThrow("cut");
    sent.length = 0;
    await publishDeb(bucket, file, sign.sign);
    expect(sent).toEqual([
      "pool/spaka_0.3.0~rc.1_amd64.deb",
      expect.stringMatching(/^dists\/candidate\/main\/binary-amd64\/by-hash\/SHA256\/[0-9a-f]{64}$/),
      "dists/candidate/main/binary-amd64/Packages",
      "dists/candidate/InRelease",
    ]);
    expect(apt(dir, "candidate").versions).toEqual(["0.3.0~rc.1"]);
  });

  test("a published version is never replaced by another build of it", async () => {
    const { publish } = repository();
    await publish(deb("0.3.0", "one"));
    await expect(publish(deb("0.3.0", "two"))).rejects.toThrow("never replaced");
  });

  test("sends nothing signed by a key makers do not have, nor another package", async () => {
    const { bucket, sent, publish } = repository();
    const wrong = signer(other.privateKey, ours.publicKey);
    try {
      await expect(publishDeb(bucket, deb("0.3.0"), wrong.sign)).rejects.toThrow("not the one Spaka's package gives");
    } finally {
      wrong.close();
    }
    await expect(publish(deb("0.3.0", "x", "other"))).rejects.toThrow("Not Spaka's package");
    expect(sent).toEqual([]);
  });

  test("the key makers have may hold the next one too, before the repository is signed with it", async () => {
    const both = signer(other.privateKey, `${ours.publicKey}\n${other.publicKey}`);
    try {
      const { dir, bucket } = repository();
      await publishDeb(bucket, deb("0.3.0"), both.sign);
      expect(apt(dir, "stable", `${ours.publicKey}\n${other.publicKey}`).versions).toEqual(["0.3.0"]);
    } finally {
      both.close();
    }
  });
});
