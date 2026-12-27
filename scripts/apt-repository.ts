// Spaka's apt repository (Q815, docs/plans/linux.md), static files at
// https://apt.spaka.app: puts a release's .deb there, and the signed index
// that announces it.
//
//   node scripts/apt-repository.ts apps/desktop/dist/Spaka-X.Y.Z-amd64.deb
//
// Run by release.yml on Linux once the release is published, with the key and
// the bucket's token of the `release` environment (docs/releasing.md). It
// writes, in this order, so that a run cut short never announces a file that
// is not there, nor an index with another's signature:
// - pool/<package>_<version>_amd64.deb, never replaced;
// - for each suite, dists/<suite>/main/binary-amd64/by-hash/SHA256/<sum>, the
//   index under a name of its own, never replaced, then the same as Packages;
// - dists/<suite>/InRelease, the index's sum, signed: what apt reads first,
//   and from then on the new version is out.
//
// A suite announces its latest version alone. `stable` has the stable ones;
// `candidate` both, so that a tester is not left on the last candidate.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bucket } from "../apps/desktop/src/main/templates/publish.ts";
import { r2AccessFrom, r2Bucket } from "../apps/desktop/src/main/templates/publish-r2.ts";

/** The public key the .deb installs, which the repository's signature must answer to. */
export const PUBLIC_KEY = join(import.meta.dirname, "../apps/desktop/build/linux/apt-key.asc");

export type Suite = "stable" | "candidate";
const INDEX = "main/binary-amd64";
const FOREVER = { type: "application/octet-stream", cache: "public, max-age=31536000, immutable", once: true };
/** What changes with each release: asked for again each time, or apt would meet an index and a signature of two releases. */
const FRESH = { type: "text/plain; charset=utf-8", cache: "no-cache", once: false };

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const field = (paragraph: string, name: string) =>
  new RegExp(`^${name}: (.*)$`, "m").exec(paragraph)?.[1] ?? fail(`No ${name} in:\n${paragraph}`);

function fail(message: string): never {
  throw new Error(message);
}

/** A candidate's version, 0.3.0~rc.1 in its package, goes to its own suite; a stable one to both. */
export function suitesOf(version: string): Suite[] {
  return version.includes("~") ? ["candidate"] : ["stable", "candidate"];
}

/** Whether a package's version comes before another's, in dpkg's order (0.3.0~rc.1, then 0.3.0). */
function before(version: string, other: string): boolean {
  try {
    execFileSync("dpkg", ["--compare-versions", version, "lt", other], { stdio: "pipe" });
    return true;
  } catch (error) {
    if ((error as { status?: number }).status === 1) return false;
    throw error;
  }
}

/** A suite's index, Packages, with this package alone. */
export function packagesIndex(control: string, path: string, deb: Buffer): Buffer {
  return Buffer.from(`${control.trimEnd()}\nFilename: ${path}\nSize: ${deb.length}\nSHA256: ${sha256(deb)}\n`);
}

/** What is signed: the suite, its date and its index's sum. */
export function releaseFile(suite: Suite, index: Buffer, date: Date): string {
  return `Origin: Spaka
Label: Spaka
Suite: ${suite}
Codename: ${suite}
Date: ${date.toUTCString().replace("GMT", "UTC")}
Architectures: amd64
Components: main
Acquire-By-Hash: yes
Description: Spaka's ${suite === "stable" ? "releases" : "candidates and releases"}
SHA256:
 ${sha256(index)} ${index.length} ${INDEX}/Packages
`;
}

/**
 * Signs with the private key, then checks the signature with the public key makers have, as apt does: an index
 * signed by another key would stop every maker's updates.
 */
export function signer(privateKey: string, publicKey: string): { sign(text: string): Buffer; close(): void } {
  const home = mkdtempSync(join(tmpdir(), "spaka-apt-key-"));
  const gpg = (args: string[], input?: string) =>
    execFileSync("gpg", ["--homedir", home, "--batch", "--quiet", ...args], { input, stdio: ["pipe", "pipe", "pipe"] });
  const close = () => {
    try {
      execFileSync("gpgconf", ["--homedir", home, "--kill", "gpg-agent"], { stdio: "ignore" });
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  };
  try {
    gpg(["--import"], privateKey);
    const keyring = join(home, "public.gpg");
    writeFileSync(keyring, gpg(["--dearmor"], publicKey));
    return {
      sign(text) {
        const signed = gpg(
          ["--pinentry-mode", "loopback", "--passphrase", "", "--digest-algo", "SHA512", "--clearsign"],
          text,
        );
        const file = join(home, "InRelease");
        writeFileSync(file, signed);
        try {
          execFileSync("gpgv", ["--homedir", home, "--keyring", keyring, file], { stdio: "pipe" });
        } catch {
          fail("The signing key is not the one Spaka's package gives makers (apps/desktop/build/linux/apt-key.asc).");
        }
        return signed;
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

/** Puts a package in the repository and announces it in its suites; a suite with a later version keeps it. */
export async function publishDeb(
  bucket: Bucket,
  deb: string,
  sign: (text: string) => Buffer,
  { date = new Date(), tell = () => {} }: { date?: Date; tell?: (line: string) => void } = {},
): Promise<void> {
  const control = execFileSync("dpkg-deb", ["--field", deb], { encoding: "utf8" });
  const [name, version, architecture] = ["Package", "Version", "Architecture"].map((key) => field(control, key));
  if (name !== "spaka" || architecture !== "amd64") fail(`Not Spaka's package for amd64: ${name}, ${architecture}`);
  const bytes = readFileSync(deb);
  const path = `pool/${name}_${version}_${architecture}.deb`;
  const index = packagesIndex(control, path, bytes);

  // Signed first: a wrong key sends nothing.
  const suites = suitesOf(version!).map((suite) => ({ suite, inRelease: sign(releaseFile(suite, index, date)) }));
  await putOnce(bucket, path, bytes);
  tell(path);
  for (const { suite, inRelease } of suites) {
    const dist = `dists/${suite}`;
    const there = (await bucket.get(`${dist}/${INDEX}/Packages`))?.toString();
    const latest = there && field(there, "Version");
    if (latest && before(version!, latest)) {
      tell(`${suite} stays at ${latest}`);
      continue;
    }
    await putOnce(bucket, `${dist}/${INDEX}/by-hash/SHA256/${sha256(index)}`, index);
    await bucket.put(`${dist}/${INDEX}/Packages`, index, FRESH);
    await bucket.put(`${dist}/InRelease`, inRelease, FRESH);
    tell(`${suite} is at ${version}`);
  }
}

/** Sends a file that is never replaced; the same one already there is a run made again. */
async function putOnce(bucket: Bucket, path: string, bytes: Buffer): Promise<void> {
  if ((await bucket.put(path, bytes, FOREVER)) === "put") return;
  const there = await bucket.get(path);
  if (!there || sha256(there) !== sha256(bytes))
    fail(`${path} is already there with other bytes: a published version is never replaced.`);
}

if (import.meta.main) {
  const deb = process.argv[2] ?? fail("Usage: node scripts/apt-repository.ts <Spaka-X.Y.Z-amd64.deb>");
  const access = r2AccessFrom(process.env);
  const missing = "missing" in access ? access.missing : [];
  const key = process.env.APT_SIGNING_KEY;
  if (!key) missing.push("APT_SIGNING_KEY");
  if ("missing" in access || !key) fail(`Missing: ${missing.join(", ")} (docs/releasing.md)`);
  const { sign, close } = signer(key, readFileSync(PUBLIC_KEY, "utf8"));
  try {
    await publishDeb(r2Bucket(access), deb, sign, { tell: console.log });
  } finally {
    close();
  }
}
