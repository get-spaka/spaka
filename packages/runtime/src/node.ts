// Reading a project from disk, for Node and Electron. A link in the project is
// followed only while it leads to a file of the project: the agent's shell may
// make links there, and these reads run outside its sandbox.
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { ProjectSource } from "./source.ts";

/** Folders of a project that are never part of its site. */
const SKIPPED = new Set(["node_modules", ".git", ".spaka"]);

/** macOS 11's, which Node does not name: no link at any step of the path. */
const O_NOFOLLOW_ANY = 0x20000000;
/** Linux's, which Node does not name: a folder held, not read, for those that may only be crossed. */
const O_PATH = 0o10000000;

/**
 * Opens a file for reading with no link at any step of its path, absolute and
 * with no "..": a link there throws ELOOP. Without waiting, so that a pipe
 * blocks nothing. macOS has a flag for it. On Linux each folder is opened from
 * the one before, which the kernel names in /proc/self/fd, so that none can be
 * changed for a link on the way. Windows has neither: the real path, checked
 * just before, is what its callers open.
 */
export function openNoLinks(file: string): number {
  const flags = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);
  if (process.platform === "darwin") return openSync(file, flags | O_NOFOLLOW_ANY);
  if (process.platform !== "linux") return openSync(file, flags | (constants.O_NOFOLLOW ?? 0));
  const names = file.split("/").filter(Boolean);
  const last = names.pop();
  if (!file.startsWith("/") || !last || [...names, last].some((name) => name === "." || name === ".."))
    throw Object.assign(new Error(`not a plain path: ${file}`), { code: "EINVAL" });
  let folder = openSync("/", O_PATH | constants.O_DIRECTORY);
  try {
    for (const name of names) {
      const at = `/proc/self/fd/${folder}/${name}`;
      let next: number;
      try {
        next = openSync(at, O_PATH | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      } catch (error) {
        // With O_DIRECTORY, a link is said to be no folder.
        if ((error as NodeJS.ErrnoException).code === "ENOTDIR" && isLink(at))
          throw Object.assign(new Error(`a link on the way: ${file}`), { code: "ELOOP" });
        throw error;
      }
      closeSync(folder);
      folder = next;
    }
    return openSync(`/proc/self/fd/${folder}/${last}`, flags | constants.O_NOFOLLOW);
  } finally {
    closeSync(folder);
  }
}

const isLink = (path: string) => !!lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink();

/** A path as it really is; by Node's own walk where the system's call fails (some Windows drives). */
const realOf = (path: string) => {
  try {
    return realpathSync.native(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw e;
    return realpathSync(path);
  }
};

const under = (fence: string, path: string) =>
  path === fence || path.startsWith(fence.endsWith(sep) ? fence : fence + sep);

/**
 * Opens a file of the project for reading where it really is, when that is
 * inside `fence` (the project's real path): its descriptor, or undefined.
 */
export function openInside(fence: string, file: string): number | undefined {
  let real: string;
  try {
    real = realOf(file);
  } catch {
    return undefined;
  }
  if (!under(fence, real)) return undefined;
  let fd: number;
  try {
    fd = openNoLinks(real);
  } catch {
    return undefined;
  }
  try {
    if (fstatSync(fd).isFile()) return fd;
  } catch {}
  closeSync(fd);
  return undefined;
}

/** A folder's real path, or undefined while it does not exist. */
export function realFolder(path: string): string | undefined {
  try {
    return realOf(path);
  } catch {
    return undefined;
  }
}

/**
 * A project read from `root`, which may be one of its folders (its test
 * records): nothing is read outside `within`, the project's own folder.
 */
export function diskSource(root: string, within = root): ProjectSource {
  const toProject = (abs: string) => relative(root, abs).split(sep).join("/");
  let known: string | undefined;
  /** The project's real path, taken once it exists; taken again before refusing, in case its folder moved. */
  const fence = (again = false) => {
    if (again || !known) known = realFolder(within);
    return known;
  };
  const open = (file: string) => {
    const top = fence();
    if (!top) return undefined;
    return openInside(top, file) ?? (fence(true) !== top && known ? openInside(known, file) : undefined);
  };
  return {
    read(path) {
      if (path.split("/").some((part) => part === ".." || part === "")) return undefined;
      const fd = open(join(root, path));
      if (fd === undefined) return undefined;
      try {
        return readFileSync(fd, "utf8");
      } catch {
        return undefined;
      } finally {
        closeSync(fd);
      }
    },
    list(dir) {
      const out: string[] = [];
      const top = fence();
      const start = realFolder(join(root, dir));
      if (!top || !start || !under(top, start)) return out;
      const walk = (abs: string) => {
        let entries: import("node:fs").Dirent[];
        try {
          entries = readdirSync(abs, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          if (entry.name.startsWith(".") || SKIPPED.has(entry.name)) continue;
          const child = join(abs, entry.name);
          if (entry.isDirectory()) walk(child);
          else if (entry.isFile()) out.push(toProject(child));
        }
      };
      walk(join(root, dir));
      return out.sort();
    },
  };
}

export * from "./clock.ts";
export {
  applyMigrations,
  applySeeds,
  MIGRATIONS_TABLE,
  type Migration,
  migrationsIn,
  moduleFiles,
  SEEDS_PENDING_TABLE,
  seedsIn,
  sqlApi,
} from "./hosts/modules.ts";
export * from "./hosts/modules-protocol.ts";
