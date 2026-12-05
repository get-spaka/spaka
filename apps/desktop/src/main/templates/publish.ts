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
import { CHANGELOG, readTemplateFolder, TEMPLATE_PACKAGE_SCOPE, TESTS, type TemplateFiles } from "./reader";
import { CATALOGUE_FILE, type Catalogue, type EarlierEntry, templateFolders } from "./release";
import { writeZip } from "./zip";

/** Where the templates are published (Q560). */
export const TEMPLATES_URL = "https://templates.spaka.app";

/** The format of the catalogue published at templates.spaka.app; the releases' was 1. */
export const PUBLISHED_FORMAT = 2;

export { CHANGELOG };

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
  const templates = byIdNewestFirst([
    ...online.templates.filter((t) => kept.has(t.id)),
    ...versions.map((v) => v.entry),
  ]);
  return {
    versions,
    removed,
    catalogue: { format: PUBLISHED_FORMAT, templates },
    changed: versions.length > 0 || removed.length > 0,
  };
}

/** The catalogue's order: by id, then each template's newest version first. */
const byIdNewestFirst = (entries: PublishedEntry[]) =>
  entries.sort(
    (a, b) =>
      a.id.localeCompare(b.id) ||
      (olderVersion(a.version, b.version) ? 1 : olderVersion(b.version, a.version) ? -1 : 0),
  );

/**
 * The versions of a GitHub release of the templates (format 1, Q250) the
 * `online` catalogue lacks, each as it is in the release that holds it, its
 * .zip checked against the size and sha256 its catalogue gives: the first
 * publish to templates.spaka.app takes up v17 and the earlier versions it
 * keeps for older apps (Q368), unbuilt.
 */
export async function planFromRelease(
  release: Catalogue,
  releases: string,
  online: PublishedCatalogue,
  get: (url: string) => Promise<Buffer> = download,
): Promise<PublishPlan> {
  const published = new Set(online.templates.map((t) => `${t.id}@${t.version}`));
  const versions: PlannedVersion[] = [];
  const all: EarlierEntry[] = [
    ...release.templates.map((t) => ({ ...t, release: release.release })),
    ...release.earlier,
  ];
  for (const old of all) {
    if (
      published.has(`${old.id}@${old.version}`) ||
      versions.some((v) => v.entry.id === old.id && v.entry.version === old.version)
    )
      continue;
    const from = (file: string) => `${releases}/download/${old.release}/${file}`;
    const zip = await get(from(old.zip.file));
    if (zip.length !== old.zip.size || sha256(zip) !== old.zip.sha256)
      throw new Error(`${old.zip.file} of ${old.release} is not the file its catalogue names: nothing was sent.`);
    const folder = versionFolder(old.id, old.version);
    const entry: PublishedEntry = {
      ...Manifest.parse(old),
      zip: { path: `${folder}/template.zip`, sha256: old.zip.sha256, size: old.zip.size },
    };
    const files: Sent[] = [{ path: entry.zip.path, bytes: zip, type: "application/zip" }];
    for (const which of ["cover", "hover"] as const) {
      const name = old[which];
      if (!name) continue;
      entry[which] = `${folder}/${which}.webp`;
      files.push({ path: entry[which], bytes: await get(from(name)), type: "image/webp" });
    }
    versions.push({ entry, files });
  }
  return {
    versions,
    removed: [],
    catalogue: {
      format: PUBLISHED_FORMAT,
      templates: byIdNewestFirst([...online.templates, ...versions.map((v) => v.entry)]),
    },
    changed: versions.length > 0,
  };
}

async function download(url: string): Promise<Buffer> {
  const answer = await fetch(url, { headers: { "user-agent": "Spaka templates publish (https://spaka.app)" } });
  if (!answer.ok) throw new Error(`${url}: HTTP ${answer.status}`);
  return Buffer.from(await answer.arrayBuffer());
}

/**
 * The templates a change touches, by their folder, from the paths it changes
 * (as `git diff --name-only` gives them): its CHANGELOG.md and its tests
 * aside, which are not published (Q560, Q666).
 */
export function touchedTemplates(paths: string[]): string[] {
  const ids = new Set<string>();
  for (const path of paths) {
    const [id, ...rest] = path.split("/");
    if (!id || !rest.length || rest.join("/") === CHANGELOG || rest[0] === TESTS) continue;
    ids.add(id);
  }
  return [...ids].sort();
}

/**
 * Why a template a pull request changes cannot be published as it is (Q560):
 * its files changed but not its version, its version went back, or that
 * version is already published. `before` is its version on the base branch,
 * undefined for a new template. `changeset`: the pull request adds a changeset
 * naming it, and the pull request "chore: release" gives it its next version
 * (Q758), so its version stays as it is.
 */
export function versionProblems(
  id: string,
  now: string,
  before: string | undefined,
  published: PublishedCatalogue,
  changeset = false,
): string[] {
  if (changeset && before === now) return [];
  if (published.templates.some((t) => t.id === id && t.version === now))
    return [
      `${id} ${now} is already published: a published version is never replaced. Add a changeset that names it: pnpm changeset (Q758).`,
    ];
  if (before === undefined) return [];
  if (before === now)
    return [
      `${id}'s files changed but its version did not (${now}): add a changeset that names it, pnpm changeset (Q758).`,
    ];
  if (olderVersion(now, before)) return [`${id}'s version goes back, from ${before} to ${now}.`];
  return [];
}

/**
 * The templates the changesets name (Q758), by their id: a changeset's front
 * matter lists `"@spaka-templates/<id>": patch`, one a line.
 */
export function changesetTemplates(texts: string[]): Set<string> {
  const ids = new Set<string>();
  for (const text of texts) {
    const front = text.match(/^---\r?\n([\s\S]*?)^---/m)?.[1] ?? "";
    for (const match of front.matchAll(new RegExp(`^\\s*["']?${TEMPLATE_PACKAGE_SCOPE}([a-z0-9-]+)["']?\\s*:`, "gm")))
      ids.add(match[1]!);
  }
  return ids;
}

/**
 * Whether a template's package.json changed in nothing but the fields
 * get-spaka/templates gives it for Changesets: its name, version and
 * `private` (Q758). Such a change is not one of the template's files: a
 * website made from it copies neither name nor version. `before` is
 * undefined when it had no package.json.
 */
export function releaseFieldsAlone(before: string | undefined, now: string | undefined): boolean {
  const rest = (text: string | undefined) => {
    if (text === undefined) return {};
    const { name: _name, version: _version, private: _private, ...others } = JSON.parse(text);
    return others;
  };
  try {
    return JSON.stringify(rest(before)) === JSON.stringify(rest(now));
  } catch {
    return false;
  }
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
        ([path]) =>
          path !== CHANGELOG &&
          !path.startsWith(`${TESTS}/`) &&
          (!path.startsWith("pictures/") || path.startsWith("pictures/pages/")),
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
