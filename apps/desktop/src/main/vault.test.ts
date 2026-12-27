import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { Sealed, type Vault } from "./sealed";
import { until } from "./test-wait";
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

/** That a file is its owner's alone. Not asked on Windows, which has no such rights: any file there reads as 0666. */
const ownersAlone = (file: string) => {
  if (process.platform !== "win32") expect(statSync(file).mode & 0o777).toBe(0o600);
};

describe("the vault on Linux (Q820)", () => {
  let dir: string;
  let key: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "vault-"));
    key = join(dir, "data", "vault-key");
    mkdirSync(join(dir, "data"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test("with a keyring, the system seals and no key of Spaka's is made", async () => {
    const keyring = system("v11");
    const vault = linuxVault(keyring, key);
    await expect(vault.keyring()).resolves.toBe(true);
    const sealed = await vault.encrypt("sk-key");
    expect(sealed.subarray(0, 3).toString()).toBe("v11");
    await expect(vault.decrypt(sealed)).resolves.toBe("sk-key");
    expect(() => statSync(key)).toThrow();
  });

  test("without one, Spaka's own key seals: nothing of it in the file, its key the maker's alone", async () => {
    const builtIn = system("v10");
    const vault = linuxVault(builtIn, key);
    await expect(vault.keyring()).resolves.toBe(false);
    const sealed = await vault.encrypt("sk-key");
    expect(sealed.subarray(0, 4).toString()).toBe("spk1");
    expect(sealed.includes(Buffer.from("sk-key"))).toBe(false);
    await expect(vault.decrypt(sealed)).resolves.toBe("sk-key");
    // Only the word that told the keyring apart went to Chromium's built-in key.
    expect(builtIn.sealed).toEqual(["spaka"]);
    ownersAlone(key);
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
    await expect(vault.keyring()).resolves.toBe(false);
    await expect(vault.decrypt(await vault.encrypt("token"))).resolves.toBe("token");
  });

  test("a keyring installed later takes the next writes; what Spaka's key sealed is stale, sealed again on reading", async () => {
    const file = join(dir, "data", "keys.bin");
    const before = new Sealed<{ openai: string }>(file, linuxVault(system("v10"), key));
    await before.load();
    before.set({ openai: "sk-key" });
    await before.saved();
    expect(readFileSync(file).subarray(0, 4).toString()).toBe("spk1");
    const keyring = linuxVault(system("v11"), key);
    expect((await keyring.encrypt("new")).subarray(0, 3).toString()).toBe("v11");
    const after = new Sealed<{ openai: string }>(file, keyring);
    await after.load();
    expect(after.get()).toEqual({ openai: "sk-key" });
    await after.saved();
    expect(readFileSync(file).subarray(0, 3).toString()).toBe("v11");
  });

  test("a file sealed by Spaka's key is read at once, the keyring's answer not waited for; a change since stands", async () => {
    const file = join(dir, "data", "keys.bin");
    const before = new Sealed<{ openai: string }>(file, linuxVault(system("v10"), key));
    await before.load();
    before.set({ openai: "sk-old" });
    await before.saved();
    // A keyring that asks the maker to unlock it, and is not answered yet.
    let unlock: () => void = () => {};
    const unlocked = new Promise<void>((done) => {
      unlock = done;
    });
    const locked: Vault = {
      encrypt: async (text) => {
        await unlocked;
        return Buffer.concat([Buffer.from("v11"), Buffer.from(text)]);
      },
      decrypt: async (data) => data.subarray(3).toString(),
    };
    const after = new Sealed<{ openai: string }>(file, linuxVault(locked, key));
    await after.load();
    expect(after.get()).toEqual({ openai: "sk-old" });
    // The maker changes the key before the keyring answers: the reseal never brings the old one back.
    after.set({ openai: "sk-new" });
    unlock();
    await until(async () => readFileSync(file).subarray(0, 3).toString() === "v11");
    await after.saved();
    expect(readFileSync(file).subarray(3).toString()).toBe(JSON.stringify({ openai: "sk-new" }));
  });

  test("a vault that says at once the seal is stale: the very text read is sealed again", async () => {
    const file = join(dir, "data", "keys.bin");
    mkdirSync(join(dir, "data"), { recursive: true });
    writeFileSync(file, `old:${JSON.stringify({ openai: "sk-old" })}`);
    const answering: Vault = {
      encrypt: async (text) => Buffer.from(`new:${text}`),
      decrypt: async (data) => data.toString().replace(/^(old|new):/, ""),
      stale: (data) => Promise.resolve(data.toString().startsWith("old:")),
    };
    const sealed = new Sealed<{ openai: string }>(file, answering);
    await sealed.load();
    expect(sealed.get()).toEqual({ openai: "sk-old" });
    await until(async () => readFileSync(file, "utf8").startsWith("new:"));
    expect(readFileSync(file, "utf8")).toBe(`new:${JSON.stringify({ openai: "sk-old" })}`);
  });

  test("the keyring is asked at the first secret written or when asked, never as the vault is made", async () => {
    const asked = system("v11");
    const vault = linuxVault(asked, key);
    await vault.decrypt(Buffer.from("v11text"));
    expect(asked.sealed).toEqual([]);
    await vault.encrypt("sk-key");
    expect(asked.sealed).toEqual(["spaka", "sk-key"]);
  });

  test("the same key from one start to the next, kept to the maker's account", async () => {
    const sealed = sealOwn(key, "secret");
    chmodSync(key, 0o644);
    expect(openOwn(key, sealed)).toBe("secret");
    ownersAlone(key);
  });

  test("a changed byte, a cut text or a missing key is refused rather than read wrong, and reading makes no key", () => {
    expect(() => openOwn(key, Buffer.from("spk1short"))).toThrow(/missing/);
    expect(() => statSync(key)).toThrow();
    const sealed = sealOwn(key, "secret");
    const changed = Buffer.from(sealed);
    changed[changed.length - 1] = (changed[changed.length - 1] ?? 0) ^ 1;
    expect(() => openOwn(key, changed)).toThrow();
    expect(() => openOwn(key, sealed.subarray(0, 20))).toThrow(/cut short/);
  });

  test("a key of the right size is never replaced, whoever made it", () => {
    const sealed = sealOwn(key, "secret");
    const made = readFileSync(key);
    sealOwn(key, "again");
    expect(readFileSync(key).equals(made)).toBe(true);
    expect(openOwn(key, sealed)).toBe("secret");
  });

  test("a key cut short, by a full disk or a crash, sealed nothing: it is replaced rather than refused forever", () => {
    writeFileSync(key, "");
    const sealed = sealOwn(key, "secret");
    expect(readFileSync(key)).toHaveLength(32);
    expect(openOwn(key, sealed)).toBe("secret");
    expect(readdirSync(join(dir, "data"))).toEqual(["vault-key"]);
  });
});
