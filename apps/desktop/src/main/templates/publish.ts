// Spaka's templates published one by one (Q560, ADR 0016): to a Cloudflare R2
// bucket at templates.spaka.app, from the main branch of get-spaka/templates.
// Each version a template's folder has and the published catalogue lacks is
// checked as a finished template, then sent into a folder of its own,
// templates/<id>/<version>/, written once and never overwritten; then
// catalogue.json, the only file that changes, last, so that it never names a
// file that is not there. The catalogue lists every published version of the
// templates main still has; an app takes the newest one it opens (Q368).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { checkTemplate } from "./check";
import { checkPackagesOnline } from "./check-packages";
import { MANIFEST, Manifest, olderVersion } from "./manifest";
import { readTemplateFolder, type TemplateFiles } from "./reader";
import { CATALOGUE_FILE, templateFolders } from "./release";
import { writeZip } from "./zip";

/** Where the templates are published (Q560). */
export const TEMPLATES_URL = "https://templates.spaka.app";

/** The format of the catalogue published at templates.spaka.app; the releases' was 1. */
export const PUBLISHED_FORMAT = 2;

/** A template's history, one entry per version (Q560): never in its .zip, never in a website. */
export const CHANGELOG = "CHANGELOG.md";

export type PublishedEntry = Manifest & {
  /** Its .zip: its path from the catalogue's address, sha256 (hex) and size in bytes. */
  zip: { path: string; sha256: string; size: number };
  /** Its pictures' paths from the catalogue's address. */
  cover?: string;
  hover?: string;
};

export type PublishedCatalogue = { format: typeof PUBLISHED_FORMAT; templates: PublishedEntry[] };

/** The folder of a template's version: written once, never overwritten or deleted. */
export const versionFolder = (id: string, version: string) => `templates/${id}/${version}`;

/** A file to send, with how it is served. */
export type Sent = { path: string; bytes: Buffer; type: string };

export type PlannedVersion = { entry: PublishedEntry; files: Sent[] };

export type PublishPlan = {
  /** The versions to send, by template id. */
  versions: PlannedVersion[];
  /** The templates that leave the catalogue, their folder gone from main. */
  removed: string[];
  /** The catalogue once they are sent. */
  catalogue: PublishedCatalogue;
  /** Whether the catalogue changes at all. */
  changed: boolean;
};

type Options = { packages?: typeof checkPackagesOnline };

/**
 * What publishing `root` (a checkout of get-spaka/templates) changes from the
 * `online` catalogue: each template version it has that is not published,
 * checked and built, and the catalogue that follows. A template with an
 * error stops it all: nothing is sent.
 */
export async function planPublish(
  root: string,
  online: PublishedCatalogue,
  { packages = checkPackagesOnline }: Options = {},
): Promise<PublishPlan> {
  const published = new Set(online.templates.map((t) => `${t.id}@${t.version}`));
  const versions: PlannedVersion[] = [];
  const ids: string[] = [];
  const problems: string[] = [];
  for (const dir of templateFolders(root)) {
    const id = idOf(dir);
    if (!id) {
      problems.push(`${dir}:\n  ✗ its ${MANIFEST} cannot be read`);
      continue;
    }
    ids.push(id.id);
    if (published.has(`${id.id}@${id.version}`)) continue;
    const built = await buildVersion(readTemplateFolder(dir), { packages });
    if ("problems" in built) problems.push(`${dir}:\n${built.problems.map((e) => `  ✗ ${e}`).join("\n")}`);
    else if (built.entry.id !== basename(dir)) problems.push(`${dir}:\n  ✗ its id is "${built.entry.id}"`);
    else versions.push(built);
  }
  if (problems.length) throw new Error(`These templates are not ready:\n${problems.join("\n")}`);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) throw new Error(`Two templates are named "${twice}".`);
  const kept = new Set(ids);
  const removed = [...new Set(online.templates.map((t) => t.id))].filter((id) => !kept.has(id)).sort();
  const templates = [...online.templates.filter((t) => kept.has(t.id)), ...versions.map((v) => v.entry)].sort(
    (a, b) =>
      a.id.localeCompare(b.id) ||
      (olderVersion(a.version, b.version) ? 1 : olderVersion(b.version, a.version) ? -1 : 0),
  );
  return {
    versions,
    removed,
    catalogue: { format: PUBLISHED_FORMAT, templates },
    changed: versions.length > 0 || removed.length > 0,
  };
}

/** A template's id and version, from its manifest alone; undefined when it cannot be read. */
function idOf(dir: string): { id: string; version: string } | undefined {
  try {
    const manifest = Manifest.safeParse(JSON.parse(readFileSync(join(dir, MANIFEST), "utf8")));
    return manifest.success ? { id: manifest.data.id, version: manifest.data.version } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A template's version, checked as a finished one with its packages online
 * (Q546), as the files it is published in: its .zip, without its cover, hover
 * or history (the pictures of its pages are in it, Q545), and its cover and
 * hover beside it, shown before it is downloaded.
 */
export async function buildVersion(
  files: TemplateFiles,
  { packages = checkPackagesOnline }: Options = {},
): Promise<PlannedVersion | { problems: string[] }> {
  const { template, errors } = await checkTemplate(files, { finished: true });
  errors.push(...(await packages(files)));
  if (!template || errors.length) return { problems: errors };
  const { manifest, pictures } = template;
  const folder = versionFolder(manifest.id, manifest.version);
  const zip = writeZip(
    new Map(
      [...files].filter(
        ([path]) => path !== CHANGELOG && (!path.startsWith("pictures/") || path.startsWith("pictures/pages/")),
      ),
    ),
  );
  const entry: PublishedEntry = {
    ...manifest,
    zip: { path: `${folder}/template.zip`, sha256: sha256(zip), size: zip.length },
  };
  const sent: Sent[] = [{ path: entry.zip.path, bytes: zip, type: "application/zip" }];
  for (const which of ["cover", "hover"] as const) {
    const bytes = pictures[which] && files.get(pictures[which]);
    if (!bytes) continue;
    entry[which] = `${folder}/${which}.webp`;
    sent.push({ path: entry[which], bytes, type: "image/webp" });
  }
  return { entry, files: sent };
}

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Where the templates are sent: R2 in the CI, a folder here and in the tests. */
export interface Bucket {
  /**
   * Sends a file; with `once`, only if nothing is at its path yet (R2's
   * `If-None-Match: *`), answering "exists" when something is.
   */
  put(path: string, bytes: Buffer, headers: { type: string; cache: string; once: boolean }): Promise<"put" | "exists">;
  /** A file's bytes, or undefined when there is none. */
  get(path: string): Promise<Buffer | undefined>;
}

/** A version's files are never replaced: kept a year by every cache. */
export const IMMUTABLE = "public, max-age=31536000, immutable";
/** The catalogue changes with each publish: kept five minutes. */
export const CATALOGUE_CACHE = "public, max-age=300";

/**
 * Sends the plan's versions, then the catalogue. A file already there with
 * the same bytes is a publish taken up again; with other bytes, a version
 * published differently, which stops it before the catalogue is written.
 */
export async function publish(
  plan: PublishPlan,
  bucket: Bucket,
  onSent: (path: string, how: "put" | "already there") => void = () => {},
): Promise<void> {
  for (const version of plan.versions)
    for (const file of version.files) {
      const how = await bucket.put(file.path, file.bytes, { type: file.type, cache: IMMUTABLE, once: true });
      if (how === "exists") {
        const there = await bucket.get(file.path);
        if (!there || sha256(there) !== sha256(file.bytes))
          throw new Error(
            `${file.path} is already published with other bytes: a published version is never replaced, give ${version.entry.name} a new version.`,
          );
        onSent(file.path, "already there");
      } else onSent(file.path, "put");
    }
  if (!plan.changed) return;
  const text = `${JSON.stringify(plan.catalogue, null, 2)}\n`;
  await bucket.put(CATALOGUE_FILE, Buffer.from(text), {
    type: "application/json; charset=utf-8",
    cache: CATALOGUE_CACHE,
    once: false,
  });
  onSent(CATALOGUE_FILE, "put");
}

/** A folder standing for the bucket: what would be published, here and in the tests. */
export function folderBucket(dir: string): Bucket {
  return {
    async put(path, bytes, { once }) {
      const file = join(dir, path);
      if (once && existsSync(file)) return "exists";
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
      return "put";
    },
    async get(path) {
      const file = join(dir, path);
      return existsSync(file) ? readFileSync(file) : undefined;
    },
  };
}

/** A catalogue at templates.spaka.app's format, its entries valid and their paths in their own folder; undefined otherwise. */
export function parsePublished(text: string): PublishedCatalogue | undefined {
  const json = JSON.parse(text) as Partial<PublishedCatalogue>;
  if (json.format !== PUBLISHED_FORMAT || !Array.isArray(json.templates)) return undefined;
  return { format: PUBLISHED_FORMAT, templates: json.templates.flatMap((t) => publishedEntry(t) ?? []) };
}

function publishedEntry(t: unknown): PublishedEntry | undefined {
  const manifest = Manifest.safeParse(t);
  if (!manifest.success) return undefined;
  const { id, version } = manifest.data;
  const folder = versionFolder(id, version);
  const zip = (t as Partial<PublishedEntry>).zip;
  if (
    !zip ||
    typeof zip.size !== "number" ||
    typeof zip.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(zip.sha256) ||
    zip.path !== `${folder}/template.zip`
  )
    return undefined;
  const picture = (which: "cover" | "hover") => {
    const path = (t as Partial<PublishedEntry>)[which];
    return path === `${folder}/${which}.webp` ? { [which]: path } : {};
  };
  return {
    ...manifest.data,
    zip: { path: zip.path, sha256: zip.sha256, size: zip.size },
    ...picture("cover"),
    ...picture("hover"),
  };
}
