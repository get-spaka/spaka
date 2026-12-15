import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { Vault } from "./sealed";
import { linuxVault, openOwn, sealOwn } from "./vault";

/** Electron's safeStorage as Linux answers it: with a keyring (`v11`), or with Chromium's built-in key (`v10`). */
const system = (prefix: "v10" | "v11"): Vault & { sealed: string[] } => {
  const sealed: string[] = [];
  return {
    sealed,
    encrypt: async (text) => {
      sealed.push(text);
      return Buffer.concat([Buffer.from(prefix), Buffer.from(text)]);
    },
    decrypt: async (data) => data.subarray(3).toString(),
  };
};

describe("the vault on Linux (Q820)", () => {
  let dir: string;
  let key: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "vault-"));
    key = join(dir, "data", "vault-key");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test("with a keyring, the system seals and no key of Spaka's is made", async () => {
    const keyring = system("v11");
    const vault = linuxVault(keyring, key);
    await expect(vault.keyring).resolves.toBe(true);
    const sealed = await vault.encrypt("sk-key");
    expect(sealed.subarray(0, 3).toString()).toBe("v11");
    await expect(vault.decrypt(sealed)).resolves.toBe("sk-key");
    expect(() => statSync(key)).toThrow();
  });

  test("without one, Spaka's own key seals: nothing of it in the file, its key the maker's alone", async () => {
    const builtIn = system("v10");
    const vault = linuxVault(builtIn, key);
    await expect(vault.keyring).resolves.toBe(false);
    const sealed = await vault.encrypt("sk-key");
    expect(sealed.subarray(0, 4).toString()).toBe("spk1");
    expect(sealed.includes(Buffer.from("sk-key"))).toBe(false);
    await expect(vault.decrypt(sealed)).resolves.toBe("sk-key");
    // Only the word that told the keyring apart went to Chromium's built-in key.
    expect(builtIn.sealed).toEqual(["spaka"]);
    expect(statSync(key).mode & 0o777).toBe(0o600);
    expect(readFileSync(key)).toHaveLength(32);
  });

  test("a system that cannot seal at all is no keyring", async () => {
    const vault = linuxVault(
      {
        encrypt: () => Promise.reject(new Error("Encryption is not available.")),
        decrypt: () => Promise.reject(new Error("Encryption is not available.")),
      },
      key,
    );
    await expect(vault.keyring).resolves.toBe(false);
    await expect(vault.decrypt(await vault.encrypt("token"))).resolves.toBe("token");
  });

  test("a keyring installed later takes the next writes, and what Spaka's key sealed stays readable", async () => {
    const before = await linuxVault(system("v10"), key).encrypt("old");
    const after = linuxVault(system("v11"), key);
    await expect(after.decrypt(before)).resolves.toBe("old");
    expect((await after.encrypt("new")).subarray(0, 3).toString()).toBe("v11");
  });

  test("the same key from one start to the next, kept to the maker's account", async () => {
    const sealed = sealOwn(key, "secret");
    chmodSync(key, 0o644);
    expect(openOwn(key, sealed)).toBe("secret");
    expect(statSync(key).mode & 0o777).toBe(0o600);
  });

  test("a changed byte, or a key that is not Spaka's, is refused rather than read wrong", () => {
    const sealed = sealOwn(key, "secret");
    const changed = Buffer.from(sealed);
    changed[changed.length - 1] = (changed[changed.length - 1] ?? 0) ^ 1;
    expect(() => openOwn(key, changed)).toThrow();
    writeFileSync(key, "short");
    expect(() => sealOwn(key, "secret")).toThrow(/not Spaka's key/);
  });
});
