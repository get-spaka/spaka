// `node scripts/publish.mjs <templates folder> --r2 | --to <folder>`: Spaka's
// templates published one by one (Q560), as the CI of get-spaka/templates does
// on each push to main, to R2 (its token in R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY and R2_BUCKET); or into a folder, to see what would be
// published. The published catalogue, at templates.spaka.app unless
// --catalogue gives another (a path or an address), says what is already
// there; --empty starts from none. Bundled, with all it needs, into that
// repository by `pnpm template:publish-script`, where it runs with Node alone;
// `pnpm template:publish` runs it here.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  type Bucket,
  folderBucket,
  PUBLISHED_FORMAT,
  type PublishedCatalogue,
  parsePublished,
  planPublish,
  publish,
  TEMPLATES_URL,
} from "./publish";
import { r2AccessFrom, r2Bucket } from "./publish-r2";
import { CATALOGUE_FILE } from "./release";

const USAGE =
  "Usage: publish <templates folder> --r2 | --to <folder> [--catalogue <catalogue.json: path or address> | --empty] [--offline, with --to only]";

export async function publishMain(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const values: Record<string, string | undefined> = {};
  const flags = new Set<string>();
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--to" || arg === "--catalogue") values[arg] = args[++i];
    else if (arg.startsWith("--")) flags.add(arg);
    else positional.push(arg);
  }
  const value = (flag: string) => values[flag];
  const [root, ...rest] = positional;
  const to = value("--to");
  const r2 = flags.has("--r2");
  // --offline: the packages not checked online, for Spaka's own checks; never for what R2 publishes.
  const offline = flags.has("--offline");
  const empty = flags.has("--empty");
  const known = new Set(["--r2", "--offline", "--empty"]);
  if (
    !root ||
    rest.length ||
    [...flags].some((f) => !known.has(f)) ||
    ("--to" in values && !to) ||
    ("--catalogue" in values && !value("--catalogue")) ||
    r2 === Boolean(to) ||
    (offline && r2) ||
    (empty && value("--catalogue"))
  ) {
    console.error(USAGE);
    return 2;
  }
  try {
    let bucket: Bucket;
    if (r2) {
      const access = r2AccessFrom(env);
      if ("missing" in access) throw new Error(`R2's access is missing: ${access.missing.join(", ")}.`);
      bucket = r2Bucket(access);
    } else bucket = folderBucket(resolve(to!));
    const online: PublishedCatalogue = empty
      ? { format: PUBLISHED_FORMAT, templates: [] }
      : await readOnline(value("--catalogue") ?? `${TEMPLATES_URL}/${CATALOGUE_FILE}`);
    if (empty) console.warn("! --empty: every template is published, as if none were.");
    if (offline) console.warn("! --offline: the templates' packages are not checked online.");
    const plan = await planPublish(resolve(root), online, offline ? { packages: async () => [] } : {});
    for (const { entry, files } of plan.versions) {
      const size = files.reduce((sum, f) => sum + f.bytes.length, 0);
      console.log(
        `✓ ${entry.name} (${entry.id} ${entry.version}): ${files.length} files, ${(size / 1e6).toFixed(1)} MB`,
      );
    }
    for (const id of plan.removed) console.log(`- ${id} leaves the catalogue; its files stay.`);
    if (!plan.changed) {
      console.log(`Nothing to publish: the catalogue has every template version of ${resolve(root)}.`);
      return 0;
    }
    await publish(plan, bucket, (path, how) => how === "already there" && console.log(`  ${path} was already there`));
    const versions = plan.catalogue.templates.length;
    const templates = new Set(plan.catalogue.templates.map((t) => t.id)).size;
    console.log(
      `${plan.versions.length} versions published, ${r2 ? "to R2" : `into ${resolve(to!)}`}; the catalogue lists ${templates} templates, ${versions} versions.`,
    );
    return 0;
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : error}`);
    return 1;
  }
}

/** The published catalogue; without it nothing is published, lest a version be sent again over itself. */
async function readOnline(from: string): Promise<PublishedCatalogue> {
  let text: string;
  if (/^https?:/.test(from)) {
    const answer = await fetch(from, { cache: "no-store" });
    if (!answer.ok)
      throw new Error(
        `The published catalogue could not be read: ${from}: HTTP ${answer.status} (--empty starts from none)`,
      );
    text = await answer.text();
  } else text = readFileSync(from, "utf8");
  const catalogue = parsePublished(text);
  if (!catalogue) throw new Error(`The published catalogue is of a format this script does not read: ${from}`);
  return catalogue;
}
