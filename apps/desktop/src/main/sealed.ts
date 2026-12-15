// What Spaka keeps secret on the maker's computer (keys, sign-ins, tokens) is
// encrypted with a key the operating system keeps: Electron's safeStorage,
// whose encryption only answers asynchronously. A sealed file is read and
// decrypted once, when the app starts, then read from memory; a change is
// in memory at once and written behind, in the order made.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { replaceFile } from "./replace-file";

/** Encrypts and decrypts with a key the operating system keeps (Electron's safeStorage). */
export type Vault = {
  encrypt(text: string): Promise<Buffer>;
  decrypt(data: Buffer): Promise<string>;
  /** Whether `data` was sealed in a way the vault no longer writes, to be sealed again (Q820). */
  stale?(data: Buffer): Promise<boolean>;
};

/**
 * Reads a sealed value. Whether its seal is stale is asked behind, never
 * waited for: the keyring may be asking the maker to unlock it, and the app
 * starts meanwhile. When it is, `reseal` keeps the value again.
 */
export async function openSealed(vault: Vault, data: Buffer, reseal: (text: string) => void): Promise<string> {
  const text = await vault.decrypt(data);
  void vault.stale?.(data).then(
    (stale) => stale && reseal(text),
    () => {},
  );
  return text;
}

/** The writes not finished yet, of every sealed file, for the app to wait for before it quits. */
const writing = new Set<Promise<void>>();

/** Resolves once every sealed file's changes are on disk. */
export async function allSealed(): Promise<void> {
  while (writing.size) await Promise.all(writing);
}

/** A value kept encrypted in a file; no file is no value. */
export class Sealed<T> {
  private value: T | undefined;
  private loaded = false;
  private queue: Promise<void> = Promise.resolve();
  /** How many times the value was set: a reseal never undoes a change made since the file was read. */
  private changes = 0;

  constructor(
    readonly file: string,
    private readonly vault: Vault,
    /** How the file's text is read and written: JSON unless said. */
    private readonly text: { parse(text: string): T; format(value: T): string } = {
      parse: (t) => JSON.parse(t) as T,
      format: (v) => JSON.stringify(v),
    },
  ) {}

  /**
   * Reads the file; one that cannot be read is no value, as before it was
   * kept. The system's key store is touched only when there is a file.
   */
  async load(): Promise<void> {
    if (this.loaded) return;
    const read = this.changes;
    let value: T | undefined;
    if (existsSync(this.file)) {
      try {
        value = this.text.parse(
          await openSealed(this.vault, readFileSync(this.file), (text) => {
            // Sealed by a key the vault no longer uses: sealed again by the one it uses now, the very text
            // read, unless the value changed since.
            if (this.changes !== read) return;
            try {
              const again = this.text.parse(text);
              if (again !== undefined) this.set(again);
            } catch {}
          }),
        );
      } catch {}
    }
    // A change made while it was read is newer than the file.
    if (this.loaded) return;
    this.value = value;
    this.loaded = true;
  }

  get(): T | undefined {
    if (!this.loaded) throw new Error(`${this.file} was read before it was loaded.`);
    return this.value;
  }

  /** Keeps a value, or removes the file for undefined. */
  set(value: T | undefined): void {
    this.changes++;
    this.value = value;
    this.loaded = true;
    const text = value === undefined ? undefined : this.text.format(value);
    const run = this.queue.then(() => this.write(text));
    this.queue = run.catch((error) => console.error(`[spaka] could not write ${this.file}:`, error));
    const done = this.queue;
    writing.add(done);
    void done.finally(() => writing.delete(done));
  }

  /** Resolves once this file's changes are on disk. */
  saved(): Promise<void> {
    return this.queue;
  }

  private async write(text: string | undefined) {
    if (text === undefined) {
      rmSync(this.file, { force: true });
      return;
    }
    const data = await this.vault.encrypt(text);
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, data, { mode: 0o600 });
    replaceFile(`${this.file}.tmp`, this.file);
  }
}
