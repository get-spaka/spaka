// Where Spaka's secrets are encrypted. With a keyring, by the system (Electron's
// safeStorage). On Linux without one, Electron would seal them with Chromium's
// built-in key, the same on every computer, and say nothing: Spaka uses a key of
// its own instead, drawn at random and kept in its data, readable by the maker's
// account alone and hidden from every confined program (Q820, ADR 0025).
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  chmodSync,
  closeSync,
  constants,
  copyFileSync,
  fsyncSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeSync,
} from "node:fs";
import { dirname } from "node:path";
import type { Vault } from "./sealed";

/** What Spaka's own key seals starts with: never one of Chromium's prefixes (`v10`, `v11`). */
const OWN = Buffer.from("spk1");
/** Chromium's prefix for text sealed with its built-in key, when no keyring answers (slice 0 of the Linux plan). */
const BUILT_IN = Buffer.from("v10");
const KEY = 32;
const IV = 12;
const TAG = 16;

/** A vault that also says, when asked, whether a keyring keeps its key. */
export type KeyringVault = Vault & { keyring: () => Promise<boolean> };

/** What `file` holds: Spaka's key, a file of another size, or nothing. */
function keyIn(file: string): Buffer | "wrong" | undefined {
  let key: Buffer;
  try {
    key = readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  // Kept to the maker's account, whatever its rights became.
  chmodSync(file, 0o600);
  return key.length === KEY ? key : "wrong";
}

/** Spaka's key in `file`, or undefined when there is none of the right size. */
function readKey(file: string): Buffer | undefined {
  const key = keyIn(file);
  return key === "wrong" ? undefined : key;
}

/**
 * Spaka's own key, made at the first need: 32 random bytes that only the
 * maker's account may read. Written whole beside it, then linked in place,
 * which fails if another start made one first: a key cut short by a full disk
 * or a crash is never left behind. One of another size sealed nothing, since
 * nothing can seal with it: it is replaced.
 */
function ownKey(file: string): Buffer {
  const found = keyIn(file);
  if (found instanceof Buffer) return found;
  mkdirSync(dirname(file), { recursive: true });
  // A key of the wrong size: nothing it could have sealed. Never one that is right, another start's.
  if (found === "wrong") rmSync(file, { force: true });
  const made = `${file}.${process.pid}.${randomBytes(4).toString("hex")}`;
  const fd = openSync(made, "wx", 0o600);
  try {
    writeSync(fd, randomBytes(KEY));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    linkSync(made, file);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // A disk without hard links (FAT, some network or FUSE ones): copied, never over another's.
    if (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS") {
      try {
        copyFileSync(made, file, constants.COPYFILE_EXCL);
        // On disk before anything is sealed with it, as the linked one is.
        const copy = openSync(file, "r");
        try {
          fsyncSync(copy);
        } finally {
          closeSync(copy);
        }
      } catch (copied) {
        if ((copied as NodeJS.ErrnoException).code !== "EEXIST") throw copied;
      }
    } else if (code !== "EEXIST") throw error;
  } finally {
    rmSync(made, { force: true });
  }
  const key = readKey(file);
  if (!key) throw new Error(`${file} could not be made`);
  return key;
}

/** Seals with Spaka's own key: its prefix, the nonce, AES-GCM's tag, the text. */
export function sealOwn(keyFile: string, text: string): Buffer {
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", ownKey(keyFile), iv, { authTagLength: TAG });
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([OWN, iv, cipher.getAuthTag(), data]);
}

/** Opens what `sealOwn` sealed; a changed or missing byte, or no key, is refused. Never makes a key. */
export function openOwn(keyFile: string, sealed: Buffer): string {
  const key = readKey(keyFile);
  if (!key) throw new Error("Spaka's key is missing");
  if (sealed.length < OWN.length + IV + TAG) throw new Error("This sealed text is cut short");
  const iv = sealed.subarray(OWN.length, OWN.length + IV);
  const tag = sealed.subarray(OWN.length + IV, OWN.length + IV + TAG);
  const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: TAG });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(sealed.subarray(OWN.length + IV + TAG)), decipher.final()]).toString("utf8");
}

/** Whether `sealed` was sealed by Spaka's own key. */
export const sealedByOwnKey = (sealed: Buffer) => sealed.subarray(0, OWN.length).equals(OWN);

/**
 * The vault on Linux. Electron's own answers do not say whether a keyring
 * answers: Spaka seals a word and looks at its first bytes, once, at the first
 * secret it writes, when asked, or behind a file Spaka's key sealed, never
 * waited for at start-up, since a locked keyring may ask the maker to unlock it. Text is read by its prefix, whichever sealed
 * it; once a keyring answers, what Spaka's key sealed is stale, to be sealed
 * again by the system.
 */
export function linuxVault(system: Vault, keyFile: string): KeyringVault {
  let probe: Promise<boolean> | undefined;
  const keyring = () => {
    probe ??= system.encrypt("spaka").then(
      (sealed) => !sealed.subarray(0, BUILT_IN.length).equals(BUILT_IN),
      () => false,
    );
    return probe;
  };
  return {
    keyring,
    encrypt: async (text) => ((await keyring()) ? system.encrypt(text) : sealOwn(keyFile, text)),
    decrypt: async (data) => (sealedByOwnKey(data) ? openOwn(keyFile, data) : system.decrypt(data)),
    stale: async (data) => sealedByOwnKey(data) && (await keyring()),
  };
}
