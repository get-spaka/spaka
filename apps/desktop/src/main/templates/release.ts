// The catalogue of a GitHub release of Spaka's templates (Q250, format 1), as
// releases v16 and v17 of get-spaka/templates hold it: each template's
// manifest, its .zip's file name, sha256 and size, its pictures, and the
// earlier versions older apps took, each with the release holding its files
// (Q368). Since Q560 the templates are published one by one to
// templates.spaka.app (publish.ts); this is read only to take up v17's files
// there, as they are, in the first publish.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Manifest } from "./manifest";

/**
 * The format of catalogue.json; an app reads only the formats it knows. An app
 * older than Q368 reads format 1 still, without `app` and `earlier`.
 */
export const CATALOGUE_FORMAT = 1;
export const CATALOGUE_FILE = "catalogue.json";

export type CatalogueEntry = Manifest & {
  /** The .zip, attached to the same release: its file name, sha256 (hex) and size in bytes. */
  zip: { file: string; sha256: string; size: number };
  /** Its pictures, attached to the same release, by file name. */
  cover?: string;
  hover?: string;
};

/** An earlier version of a template, for apps older than its later ones need. */
export type EarlierEntry = CatalogueEntry & {
  /** The release's tag whose assets its .zip and pictures are. */
  release: string;
};

export type Catalogue = {
  format: typeof CATALOGUE_FORMAT;
  /** The release's tag, whose assets the files are. */
  release: string;
  templates: CatalogueEntry[];
  /** Earlier versions still needed by older apps, newest first for each template (Q368). */
  earlier: EarlierEntry[];
};

/** The folders of `root` that hold a template. */
export function templateFolders(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => join(root, e.name))
    .filter((dir) => {
      try {
        return readdirSync(dir).includes("template.json");
      } catch {
        return false;
      }
    })
    .sort();
}

/** A catalogue of a format this app knows, its entries' manifests valid; undefined otherwise. */
export function parseCatalogue(text: string): Catalogue | undefined {
  const json = JSON.parse(text) as Partial<Catalogue>;
  if (json.format !== CATALOGUE_FORMAT || typeof json.release !== "string" || !Array.isArray(json.templates))
    return undefined;
  const templates = json.templates.flatMap((t) => entryOf(t) ?? []);
  const earlier = (Array.isArray(json.earlier) ? json.earlier : []).flatMap((t) => {
    const entry = entryOf(t);
    const release = (t as Partial<EarlierEntry>).release;
    return entry && typeof release === "string" && /^[\w.-]+$/.test(release) ? { ...entry, release } : [];
  });
  return { format: CATALOGUE_FORMAT, release: json.release, templates, earlier };
}

/** An entry whose manifest is valid and whose file names stay in their release; undefined otherwise. */
function entryOf(t: unknown): CatalogueEntry | undefined {
  const manifest = Manifest.safeParse(t);
  const zip = (t as Partial<CatalogueEntry>).zip;
  if (
    !manifest.success ||
    !zip ||
    typeof zip.size !== "number" ||
    !/^[a-f0-9]{64}$/.test(zip.sha256) ||
    !/^[\w.-]+\.zip$/.test(zip.file)
  )
    return undefined;
  const pictures = (name: unknown) => (typeof name === "string" && /^[\w.-]+\.webp$/.test(name) ? name : undefined);
  const cover = pictures((t as CatalogueEntry).cover);
  const hover = pictures((t as CatalogueEntry).hover);
  return { ...manifest.data, zip, ...(cover ? { cover } : {}), ...(hover ? { hover } : {}) };
}
