import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { allSealed, Sealed, type Vault } from "./sealed";

// A stand-in for the keychain that answers later, as Electron's safeStorage does.
const later = () => new Promise((r) => setTimeout(r, 5));
const vault: Vault = {
  encrypt: async (text) => {
    await later();
    return Buffer.from(`sealed:${text}`);
  },
  decrypt: async (data) => {
    await later();
    return data.toString().replace(/^sealed:/, "");
  },
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sealed-"));
});
afterEach(async () => {
  await allSealed();
  rmSync(dir, { recursive: true, force: true });
});

test("no file is no value; a value is kept encrypted, read again by the next start", async () => {
  const file = join(dir, "keys.bin");
  const keys = new Sealed<{ openai?: string }>(file, vault);
  await keys.load();
  expect(keys.get()).toBeUndefined();
  keys.set({ openai: "sk-1" });
  expect(keys.get()).toEqual({ openai: "sk-1" });
  await keys.saved();
  expect(readFileSync(file, "utf8")).toBe('sealed:{"openai":"sk-1"}');
  const again = new Sealed<{ openai?: string }>(file, vault);
  await again.load();
  expect(again.get()).toEqual({ openai: "sk-1" });
});

test("changes are written in the order made, the last one stays; undefined removes the file", async () => {
  const file = join(dir, "key.bin");
  const key = new Sealed<string>(file, vault, { parse: (t) => t, format: (t) => t });
  await key.load();
  key.set("one");
  key.set("two");
  key.set("three");
  await allSealed();
  expect(readFileSync(file, "utf8")).toBe("sealed:three");
  key.set(undefined);
  await key.saved();
  expect(existsSync(file)).toBe(false);
  expect(key.get()).toBeUndefined();
});

test("a file that cannot be read is no value", async () => {
  const file = join(dir, "broken.bin");
  writeFileSync(file, "sealed:not json");
  const broken = new Sealed<object>(file, vault);
  await broken.load();
  expect(broken.get()).toBeUndefined();
});

test("read before it is loaded, it says so; a change made while it loads is kept", async () => {
  const file = join(dir, "early.bin");
  writeFileSync(file, 'sealed:"old"');
  const early = new Sealed<string>(file, vault);
  expect(() => early.get()).toThrow(/before it was loaded/);
  const loading = early.load();
  early.set("new");
  await loading;
  expect(early.get()).toBe("new");
});
