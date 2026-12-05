// `node scripts/publish.mjs <templates folder> …`: Spaka's templates published
// one by one (Q560), as the CI of get-spaka/templates runs it.
//
// - `--r2` or `--to <folder>`: publishes the template versions the folder has
//   and the published catalogue lacks, to R2 on each push to main (its token in
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET), or into
//   a folder, to see what would be published.
// - `--changed-since <ref>`: a pull request's check. Each template whose files
//   change since `ref` (its CHANGELOG.md aside) has a new version, not yet
//   published, and passes the checks of a finished template. Nothing is sent.
// - `--from-release <catalogue.json of a release>` with `--r2` or `--to`: the
//   files of a GitHub release of the templates, each version as it is there,
//   its .zip checked against its sha256: the first publish, from v17.
//
// The published catalogue is read at templates.spaka.app unless --catalogue
// gives another (a path or an address); --empty starts from none. Bundled,
// with all it needs, into that repository by `pnpm template:publish-script`,
// where it runs with Node alone; `pnpm template:publish` and `pnpm
// template:changed` run it here.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { MANIFEST } from "./manifest";
import {
  type Bucket,
  buildVersion,
  changesetTemplates,
  folderBucket,
  PUBLISHED_FORMAT,
  type PublishedCatalogue,
  type PublishPlan,
  parsePublished,
  planFromRelease,
  planPublish,
  publish,
  releaseFieldsAlone,
  TEMPLATES_URL,
  touchedTemplates,
  versionProblems,
} from "./publish";
import { r2AccessFrom, r2Bucket } from "./publish-r2";
import { readTemplateFolder } from "./reader";
import { CATALOGUE_FILE, parseCatalogue } from "./release";

const USAGE = [
  "Usage: publish <templates folder> --r2 | --to <folder> [--catalogue <catalogue.json: path or address> | --empty] [--offline, with --to only]",
  "       publish <templates folder> --changed-since <git ref> [--catalogue …] [--offline]",
  "       publish <templates folder> --from-release <a release's catalogue.json: address or path> --r2 | --to <folder> [--catalogue … | --empty]",
].join("\n");

const VALUED = new Set(["--to", "--catalogue", "--changed-since", "--from-release"]);
const FLAGS = new Set(["--r2", "--offline", "--empty"]);

export async function publishMain(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const values: Record<string, string | undefined> = {};
  const flags = new Set<string>();
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (VALUED.has(arg)) values[arg] = args[++i];
    else if (arg.startsWith("--")) flags.add(arg);
    else positional.push(arg);
  }
  const value = (flag: string) => values[flag];
  const [root, ...rest] = positional;
  const to = value("--to");
  const since = value("--changed-since");
  const release = value("--from-release");
  const r2 = flags.has("--r2");
  // --offline: the packages not checked online, for Spaka's own checks; never for what R2 publishes.
  const offline = flags.has("--offline");
  const empty = flags.has("--empty");
  const sends = r2 || to !== undefined;
  if (
    !root ||
    rest.length ||
    [...flags].some((f) => !FLAGS.has(f)) ||
    Object.entries(values).some(([, v]) => !v) ||
    (since !== undefined && (sends || release !== undefined || empty)) ||
    (since === undefined && r2 === Boolean(to)) ||
    (offline && r2) ||
    (empty && value("--catalogue"))
  ) {
    console.error(USAGE);
    return 2;
  }
  try {
    if (offline) console.warn("! --offline: the templates' packages are not checked online.");
    const options = offline ? { packages: async () => [] } : {};
    const catalogue = value("--catalogue") ?? `${TEMPLATES_URL}/${CATALOGUE_FILE}`;
    if (since !== undefined)
      return await checkChanged(resolve(root), since, await readOnline(catalogue, { missingIsEmpty: true }), options);

    let bucket: Bucket;
    if (r2) {
      const access = r2AccessFrom(env);
      if ("missing" in access) throw new Error(`R2's access is missing: ${access.missing.join(", ")}.`);
      bucket = r2Bucket(access);
    } else bucket = folderBucket(resolve(to!));
    // Taking up a release is the first publish: a catalogue not published yet is then an empty one.
    // To R2, the catalogue is read from the bucket itself, never from the cache in front of it (5 minutes):
    // two merges close together then never start from the same one.
    const online: PublishedCatalogue = empty
      ? { format: PUBLISHED_FORMAT, templates: [] }
      : r2 && !value("--catalogue")
        ? await readFromBucket(bucket, { missingIsEmpty: release !== undefined })
        : await readOnline(catalogue, { missingIsEmpty: release !== undefined });
    if (empty) console.warn("! --empty: every template is published, as if none were.");
    const plan = release
      ? await planFromRelease(await readRelease(release), releasesOf(release), online)
      : await planPublish(resolve(root), online, options);
    report(plan);
    if (!plan.changed) {
      console.log(
        release
          ? `Nothing to take up: the catalogue has every version of ${release}.`
          : `Nothing to publish: the catalogue has every template version of ${resolve(root)}.`,
      );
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

function report(plan: PublishPlan) {
  for (const { entry, files } of plan.versions) {
    const size = files.reduce((sum, f) => sum + f.bytes.length, 0);
    console.log(`✓ ${entry.name} (${entry.id} ${entry.version}): ${files.length} files, ${(size / 1e6).toFixed(1)} MB`);
  }
  for (const id of plan.removed) console.log(`- ${id} leaves the catalogue; its files stay.`);
}

/**
 * A pull request's check (Q560): the templates whose files change since
 * `since`, each with a new version that is not published yet, or a changeset
 * the pull request adds that names it (Q758), checked as a finished template,
 * its packages online.
 */
async function checkChanged(
  root: string,
  since: string,
  online: PublishedCatalogue,
  options: Parameters<typeof buildVersion>[1],
): Promise<number> {
  const git = (...args: string[]) => {
    const run = spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
    return { ok: run.status === 0, out: run.stdout ?? "", err: (run.stderr ?? "").trim() };
  };
  const diff = git("diff", "--name-only", `${since}...HEAD`);
  if (!diff.ok) throw new Error(`git could not compare with ${since}: ${diff.err}`);
  // The changesets the pull request adds, and the templates they name (Q758).
  const added = git("diff", "--name-only", "--diff-filter=A", `${since}...HEAD`, "--", ".changeset/");
  const named = changesetTemplates(
    added.out
      .split("\n")
      .filter((path) => /^\.changeset\/[^/]+\.md$/.test(path) && existsSync(join(root, path)))
      .map((path) => readFileSync(join(root, path), "utf8")),
  );
  let failed = false;
  let templates = 0;
  // A package.json that gains its name and version for Changesets alone is no change of the template's (Q758).
  const paths = diff.out
    .split("\n")
    .filter(Boolean)
    .filter((path) => {
      if (!/^[^/]+\/package\.json$/.test(path)) return true;
      const before = git("show", `${since}:${path}`);
      const now = join(root, path);
      return !releaseFieldsAlone(
        before.ok ? before.out : undefined,
        existsSync(now) ? readFileSync(now, "utf8") : undefined,
      );
    });
  for (const id of touchedTemplates(paths)) {
    const dir = join(root, id);
    const before = git("show", `${since}:${id}/${MANIFEST}`);
    const beforeVersion = before.ok ? (JSON.parse(before.out) as { version?: string }).version : undefined;
    if (!existsSync(join(dir, MANIFEST))) {
      // A folder that holds no template, then or now (scripts/, .github/), is none of this check's.
      if (before.ok) {
        templates++;
        console.log(`- ${id} is removed: it leaves the catalogue at the next publish; its files stay.`);
      }
      continue;
    }
    templates++;
    const built = await buildVersion(readTemplateFolder(dir), options);
    const now = "entry" in built ? built.entry.version : JSON.parse(readFileSync(join(dir, MANIFEST), "utf8")).version;
    const problems = [
      ...versionProblems(id, now, beforeVersion, online, named.has(id)),
      ...("problems" in built ? built.problems : []),
    ];
    if (problems.length) {
      failed = true;
      console.log(`✗ ${id} ${now}:`);
      for (const p of problems) console.log(`  ✗ ${p}`);
    } else if (named.has(id) && beforeVersion === now)
      console.log(`✓ ${id} ${now}: its changeset gives it its next version in the pull request "chore: release"`);
    else console.log(`✓ ${id} ${beforeVersion ? `${beforeVersion} → ` : ""}${now}: ready to publish`);
  }
  if (!templates) console.log(`No template changes since ${since}, their CHANGELOG.md aside.`);
  return failed ? 1 : 0;
}

/**
 * The published catalogue; without it nothing is published, lest a version be
 * sent again over itself. A pull request's check, which sends nothing, and
 * the first publish, taking up a release, take a catalogue not published yet
 * (a 404, never another error) for an empty one.
 */
async function readOnline(from: string, { missingIsEmpty = false } = {}): Promise<PublishedCatalogue> {
  let text: string;
  if (/^https?:/.test(from)) {
    const answer = await fetch(from, { cache: "no-store" });
    if (answer.status === 404 && missingIsEmpty) {
      console.warn(`! No catalogue is published at ${from} yet: every version counts as unpublished.`);
      return { format: PUBLISHED_FORMAT, templates: [] };
    }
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

/** The catalogue as the bucket holds it now. */
async function readFromBucket(bucket: Bucket, { missingIsEmpty = false } = {}): Promise<PublishedCatalogue> {
  const bytes = await bucket.get(CATALOGUE_FILE);
  if (!bytes) {
    if (missingIsEmpty) {
      console.warn("! The bucket holds no catalogue yet: this is the first publish.");
      return { format: PUBLISHED_FORMAT, templates: [] };
    }
    throw new Error("The bucket holds no catalogue.json: take up a release first (--from-release), or --empty.");
  }
  const catalogue = parsePublished(bytes.toString("utf8"));
  if (!catalogue) throw new Error("The bucket's catalogue.json is of a format this script does not read.");
  return catalogue;
}

/** A GitHub release's catalogue (format 1). */
async function readRelease(from: string) {
  let text: string;
  if (/^https?:/.test(from)) {
    const answer = await fetch(from);
    if (!answer.ok) throw new Error(`The release's catalogue could not be read: ${from}: HTTP ${answer.status}`);
    text = await answer.text();
  } else text = readFileSync(from, "utf8");
  const catalogue = parseCatalogue(text);
  if (!catalogue) throw new Error(`${from} is not a release's catalogue this script reads.`);
  return catalogue;
}

/** The releases' address a release's catalogue comes from: `…/releases` of its repository. */
function releasesOf(from: string): string {
  const match = /^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases)\//.exec(from);
  return match?.[1] ?? "https://github.com/get-spaka/templates/releases";
}
