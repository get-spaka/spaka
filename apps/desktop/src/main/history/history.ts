// A project's history (decisions, Q84): snapshots of its files kept in the
// app's data, linked to the project by its identifier, without git. Each file
// is stored once per content, under its hash; a snapshot lists which content
// each path had. Going back to a snapshot adds a new one: the line stays single.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { isNewManifest, readSiteField } from "../packages/site-package";
import { replaceFile } from "../replace-file";

/**
 * "hand": an edit the maker made in the preview, written by the app (Q94);
 * "sync": what came back from the project's git repository (Q725, Q728).
 */
export type SnapshotKind = "start" | "turn" | "outside" | "restore" | "hand" | "sync";

export type Snapshot = {
  id: string;
  at: number;
  kind: SnapshotKind;
  /** What led to it: the maker's message; for a restore, the label of the snapshot gone back to. */
  label: string;
  /** For a restore: the snapshot gone back to. */
  from?: string;
  /** For a turn: the short title the agent gave what it changed (Q726). */
  title?: string;
  files: Record<string, string>;
};

/** The preview's test records, which the history keeps although they are in Spaka's own folder (Q172). */
const TEST_RECORDS = ".spaka/test-records";

/**
 * What the history keeps out: Spaka's own folder (its test records
 * excepted), hidden files, installed packages.
 */
export function tracked(path: string): boolean {
  const parts = path.split("/");
  if (parts.includes("node_modules")) return false;
  if (path === ".spaka" || path === TEST_RECORDS || path.startsWith(`${TEST_RECORDS}/`))
    return !parts.slice(2).some((part) => part.startsWith("."));
  return !parts.some((part) => part.startsWith("."));
}

/** What an export copies: what the history keeps, without Spaka's own folder (Q172: test records never published). */
export function published(path: string): boolean {
  return tracked(path) && path.split("/")[0] !== ".spaka";
}

export class History {
  private readonly objects: string;
  private readonly index: string;
  private cache: Snapshot[] | undefined;

  constructor(
    dataDir: string,
    private readonly projectDir: string,
    /** Told of each new snapshot, a restore's too: the Git sync commits it (Q725). */
    private readonly onSnapshot?: (snapshot: Snapshot) => void,
  ) {
    const dir = join(dataDir, "history");
    this.objects = join(dir, "objects");
    this.index = join(dir, "snapshots.json");
  }

  list(): Snapshot[] {
    if (!this.cache) {
      try {
        this.cache = JSON.parse(readFileSync(this.index, "utf8")) as Snapshot[];
      } catch {
        this.cache = [];
      }
    }
    return this.cache;
  }

  /** The project's files as they are on disk, as path → content hash. */
  scan(): Record<string, string> {
    const files: Record<string, string> = {};
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, entry.name);
        const rel = relative(this.projectDir, abs).split("\\").join("/");
        if (!tracked(rel)) continue;
        if (entry.isDirectory()) walk(abs);
        else if (entry.isFile()) files[rel] = this.store(readFileSync(abs));
      }
    };
    if (existsSync(this.projectDir)) walk(this.projectDir);
    return files;
  }

  /** Nothing written yet, by the maker or the agent: no file, or only a new project's package.json. */
  private untouched(files: Record<string, string>): boolean {
    const paths = Object.keys(files);
    if (paths.length === 0) return true;
    if (paths.length > 1 || paths[0] !== "package.json") return false;
    return isNewManifest(readFileSync(join(this.projectDir, "package.json"), "utf8"));
  }

  /**
   * Takes a snapshot of the files as they are, unless nothing changed since
   * the last one. Returns the new snapshot, or undefined.
   */
  snapshot(kind: SnapshotKind, label: string, more: { title?: string } = {}): Snapshot | undefined {
    const files = this.scan();
    const last = this.list().at(-1);
    if (last && same(last.files, files)) return undefined;
    // An empty folder before anything was written is not worth a snapshot, nor is a new
    // project's, which holds only the package.json Spaka wrote for it (Q715).
    if (!last && kind !== "turn" && this.untouched(files)) return undefined;
    const snapshot: Snapshot = {
      id: randomUUID(),
      at: Date.now(),
      kind,
      label,
      ...(more.title ? { title: more.title } : {}),
      files,
    };
    this.save([...this.list(), snapshot]);
    this.onSnapshot?.(snapshot);
    return snapshot;
  }

  /** Puts the project's files back as a snapshot had them, and records it as a new snapshot. */
  restore(id: string): Snapshot {
    const target = this.list().find((s) => s.id === id);
    if (!target) throw new Error("This version is no longer in the history.");
    // What the maker changed by hand since the last snapshot is kept too.
    this.snapshot("outside", "Changes made outside Spaka");
    const now = this.scan();
    for (const [path, hash] of Object.entries(target.files)) {
      if (now[path] === hash) continue;
      const abs = join(this.projectDir, path);
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, readFileSync(join(this.objects, hash)));
    }
    for (const path of Object.keys(now)) {
      if (path in target.files) continue;
      rmSync(join(this.projectDir, path), { force: true });
      this.removeEmptyParents(dirname(join(this.projectDir, path)));
    }
    // Spaka knows the website's package.json field as restored, to put it back after the agent (Q715).
    readSiteField(this.projectDir);
    const snapshot: Snapshot = {
      id: randomUUID(),
      at: Date.now(),
      kind: "restore",
      label: target.label,
      from: target.id,
      files: { ...target.files },
    };
    this.save([...this.list(), snapshot]);
    this.onSnapshot?.(snapshot);
    return snapshot;
  }

  /** A file as it was after the first turn of the agent that wrote it; with `matches`, the first such version that matches. */
  firstByAgent(path: string, matches?: (content: string) => boolean): string | undefined {
    const seen = new Set<string>();
    for (const s of this.list()) {
      const hash = s.kind === "turn" ? s.files[path] : undefined;
      if (!hash || seen.has(hash)) continue;
      seen.add(hash);
      let content: string;
      try {
        content = readFileSync(join(this.objects, hash), "utf8");
      } catch {
        if (matches) continue;
        return undefined;
      }
      if (!matches || matches(content)) return content;
    }
    return undefined;
  }

  /** The snapshot an "undo" goes back to: the one before the last change. */
  undoTarget(): Snapshot | undefined {
    const list = this.list();
    const current = this.scan();
    const last = list.at(-1);
    // Changes since the last snapshot are undone first.
    if (last && !same(last.files, current)) return last;
    for (let i = list.length - 2; i >= 0; i--) if (!same(list[i]!.files, current)) return list[i];
    return undefined;
  }

  private store(content: Buffer): string {
    const hash = createHash("sha256").update(content).digest("hex");
    const file = join(this.objects, hash);
    if (!existsSync(file)) {
      mkdirSync(this.objects, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, content);
      replaceFile(tmp, file);
    }
    return hash;
  }

  private save(list: Snapshot[]) {
    mkdirSync(dirname(this.index), { recursive: true });
    const tmp = `${this.index}.tmp`;
    writeFileSync(tmp, JSON.stringify(list));
    replaceFile(tmp, this.index);
    this.cache = list;
  }

  private removeEmptyParents(dir: string) {
    while (dir.startsWith(this.projectDir) && dir !== this.projectDir) {
      try {
        if (readdirSync(dir).length || !statSync(dir).isDirectory()) return;
        rmdirSync(dir);
      } catch {
        return;
      }
      dir = dirname(dir);
    }
  }
}

function same(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
