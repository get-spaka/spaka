// A key made for one check, as docs/releasing.md has the real one made: it
// signs a test's apt repository, and is never kept.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function testKey(): { privateKey: string; publicKey: string } {
  const home = mkdtempSync(join(tmpdir(), "spaka-test-key-"));
  const gpg = (...args: string[]) =>
    execFileSync("gpg", ["--homedir", home, "--batch", "--quiet", "--passphrase", "", ...args], {
      encoding: "utf8",
      stdio: "pipe",
    });
  try {
    gpg("--quick-generate-key", "Spaka's checks <test@example.com>", "ed25519", "sign", "never");
    return { privateKey: gpg("--armor", "--export-secret-keys"), publicKey: gpg("--armor", "--export") };
  } finally {
    try {
      execFileSync("gpgconf", ["--homedir", home, "--kill", "gpg-agent"], { stdio: "ignore" });
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }
}
