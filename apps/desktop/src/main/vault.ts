// Where Spaka's secrets are encrypted. With a keyring, by the system (Electron's
// safeStorage). On Linux without one, Electron would seal them with Chromium's
// built-in key, the same on every computer, and say nothing: Spaka uses a key of
// its own instead, drawn at random and kept in its data, readable by the maker's
// account alone and hidden from every confined program (Q820, ADR 0025).
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Vault } from "./sealed";

/** What Spaka's own key seals starts with: never one of Chromium's prefixes (`v10`, `v11`). */
const OWN = Buffer.from("spk1");
/** Chromium's prefix for text sealed with its built-in key, when no keyring answers (slice 0 of the Linux plan). */
const BUILT_IN = Buffer.from("v10");
const IV = 12;
const TAG = 16;

/** A vault that also says whether a keyring keeps its key. */
export type KeyringVault = Vault & { keyring: Promise<boolean> };

/**
 * Spaka's own key, from `file`: made at the first need, 32 random bytes that
 * only the maker's account may read. A key of another size is no key: a new
 * one would make every sealed file unreadable, so it is refused.
 */
function ownKey(file: string): Buffer {
  let key: Buffer;
  try {
    key = readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    mkdirSync(dirname(file), { recursive: true });
    try {
      // `wx`: two windows of Spaka starting together never write two keys.
      writeFileSync(file, randomBytes(32), { mode: 0o600, flag: "wx" });
    } catch (made) {
      if ((made as NodeJS.ErrnoException).code !== "EEXIST") throw made;
    }
    key = readFileSync(file);
  }
  if (key.length !== 32) throw new Error(`${file} is not Spaka's key`);
  // Kept to the maker's account, whatever its rights became.
  chmodSync(file, 0o600);
  return key;
}

/** Seals with Spaka's own key: its prefix, the nonce, AES-GCM's tag, the text. */
export function sealOwn(keyFile: string, text: string): Buffer {
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", ownKey(keyFile), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([OWN, iv, cipher.getAuthTag(), data]);
}

/** Opens what `sealOwn` sealed; a changed byte is refused. */
export function openOwn(keyFile: string, sealed: Buffer): string {
  const iv = sealed.subarray(OWN.length, OWN.length + IV);
  const tag = sealed.subarray(OWN.length + IV, OWN.length + IV + TAG);
  const decipher = createDecipheriv("aes-256-gcm", ownKey(keyFile), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(sealed.subarray(OWN.length + IV + TAG)), decipher.final()]).toString("utf8");
}

/** Whether `sealed` was sealed by Spaka's own key. */
export const sealedByOwnKey = (sealed: Buffer) => sealed.subarray(0, OWN.length).equals(OWN);

/**
 * The vault on Linux. Electron's own answers do not say whether a keyring
 * answers: Spaka seals a word and looks at its first bytes, once. Text is
 * read by its prefix, whichever sealed it, so that a keyring installed later
 * takes the next writes and the earlier ones stay readable.
 */
export function linuxVault(system: Vault, keyFile: string): KeyringVault {
  const keyring = system.encrypt("spaka").then(
    (sealed) => !sealed.subarray(0, BUILT_IN.length).equals(BUILT_IN),
    () => false,
  );
  return {
    keyring,
    encrypt: async (text) => ((await keyring) ? system.encrypt(text) : sealOwn(keyFile, text)),
    decrypt: async (data) => (sealedByOwnKey(data) ? openOwn(keyFile, data) : system.decrypt(data)),
  };
}
