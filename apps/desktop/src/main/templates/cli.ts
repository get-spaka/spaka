// `pnpm template:check <folder or .zip>`: a template's checks, for its author
// (and for us, making the app's own), its packages' online; `pnpm
// template:install`, its packages and lockfile; `pnpm template:image`, its
// images; `pnpm template:publish`, `pnpm template:changed` and `pnpm
// template:snapshot`, Spaka's published templates (Q560); `pnpm
// template:shoot --against`, two shoots' pages compared. Bundled and run by
// scripts/template.mjs.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { IMAGE_ASPECTS, IMAGE_MODELS, type ImageAspect, imageModelForRequest } from "../../shared/image-models";
import { devKey } from "../dev-keys";
import { generateImage, type ImageCredentials, splitImageModel } from "../images/generate";
import { generateIntoMedia } from "../images/into-media";
import { useFoundImage as addFoundImage, slug } from "../media/library";
import { type FoundImage, type ImageFinder, ImageSearch, imagesAnswer, USER_AGENT } from "../media/search";
import { pnpmFolders, pnpmInProject } from "../packages/pnpm";
import { Unreachable } from "../packages/rules";
import { checkTemplate } from "./check";
import { checkPackagesOnline } from "./check-packages";
import { compatibleEntries, TEMPLATES_URL } from "./library";
import { comparePictures } from "./pictures";
import { type PublishedCatalogue, parsePublished } from "./publish";
import { readTemplateFolder, readTemplateZip } from "./reader";
import { CATALOGUE_FILE } from "./release";

export { publishMain } from "./publish-main";

export async function main(args: string[]): Promise<number> {
  const finished = args.includes("--finished");
  const targets = args.filter((a) => !a.startsWith("--"));
  if (!targets.length) {
    console.error("Usage: pnpm template:check <template folder or .zip>… [--finished]");
    return 2;
  }
  // Several at once share what npm, OSV and deps.dev say of their packages.
  let failed = false;
  for (const target of targets) if ((await checkOne(target, finished)) !== 0) failed = true;
  return failed ? 1 : 0;
}

async function checkOne(target: string, finished: boolean): Promise<number> {
  const path = resolve(target);
  let result: Awaited<ReturnType<typeof checkTemplate>>;
  try {
    const files = statSync(path).isDirectory() ? readTemplateFolder(path) : readTemplateZip(readFileSync(path));
    result = await checkTemplate(files, { finished });
    // Its packages as npm, OSV and deps.dev say (Q546): the check needs the network.
    result.errors.push(...(await checkPackagesOnline(files)));
  } catch (error) {
    const reason = error instanceof Unreachable ? `${error.message} Its packages could not be checked.` : error;
    console.error(`✗ ${target}: ${reason instanceof Error ? reason.message : reason}`);
    return 1;
  }
  const { template, errors, warnings } = result;
  const title = template ? `${template.manifest.name} (${template.manifest.id} ${template.manifest.version})` : target;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  console.log(`${title}: ${count(errors.length, "error")}, ${count(warnings.length, "warning")}`);
  for (const e of errors) console.log(`  ✗ ${e}`);
  for (const w of warnings) console.log(`  ! ${w}`);
  if (template && !errors.length)
    console.log(
      `  ${template.blocks.length} blocks, ${template.packages.length} packages, ${template.credits.length} credited media files`,
    );
  return errors.length ? 1 : 0;
}

/**
 * `pnpm template:install <template folder>`: its packages installed as Spaka
 * installs a website's, with Spaka's pnpm and settings (ADR 0013), which
 * writes the lockfile the template ships (Q546). Its node_modules serve its
 * author only: a template never holds them. Spaka's pnpm and its store are
 * kept in `dataDir`.
 */
export async function installMain(args: string[], dataDir: string): Promise<number> {
  const target = args.find((a) => !a.startsWith("--"));
  if (!target || !existsSync(join(resolve(target), "template.json"))) {
    console.error("Usage: pnpm template:install <template folder>");
    return 2;
  }
  const projectDir = resolve(target);
  try {
    const run = await pnpmInProject("install", [], {
      projectDir,
      folders: pnpmFolders(dataDir),
      nodeBinDir: dirname(process.execPath),
    });
    for (const note of run.notes) console.log(`  ! ${note}`);
    if (!run.ok) {
      for (const e of run.report.errors) console.error(`✗ ${e.message}`);
      if (!run.report.errors.length) console.error(`✗ pnpm stopped (${run.code}).`);
      return 1;
    }
    console.log(`✓ ${join(projectDir, "pnpm-lock.yaml")}: run pnpm template:check on it.`);
    return 0;
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : error}`);
    return 1;
  }
}

/**
 * `pnpm template:image find <words>` and `pnpm template:image use <folder> <id> <name> <alt>`:
 * find_images and use_image for a template made in this repository (Q258), the
 * same searches and the same credits as the app's. What a search found is kept
 * in `dir` for the next command, with a small copy of each image to look at.
 * `use <folder> <list file>` adds several, one a line, each tried again while
 * the source is busy.
 */
export async function imageMain(args: string[], dir: string): Promise<number> {
  const [command, ...rest] = args;
  const search = new ImageSearch();
  const store = join(dir, "found.json");
  const known: Record<string, FoundImage> = existsSync(store) ? JSON.parse(readFileSync(store, "utf8")) : {};
  if (command === "find" && rest.length) {
    const query = rest.join(" ");
    const result = await search.search(query, 10);
    mkdirSync(dir, { recursive: true });
    for (const image of result.images) known[image.id] = image;
    writeFileSync(store, `${JSON.stringify(known, null, 2)}\n`);
    console.log(
      imagesAnswer(query, result).replace(
        "call use_image with its id, a short file name and an alternative text saying what it shows",
        "run pnpm template:image use <template folder> <id> <short file name> <alternative text saying what it shows>",
      ),
    );
    const looks: string[] = [];
    for (const [i, image] of result.images.entries()) {
      const bytes = await search.preview(image);
      if (!bytes) continue;
      const path = join(dir, `${slug(query)}-${i + 1}.${bytes[0] === 0x89 ? "png" : "jpg"}`);
      writeFileSync(path, bytes);
      looks.push(`${i + 1}. ${path}`);
    }
    if (looks.length) console.log(`\nSmall copies to look at:\n${looks.join("\n")}`);
    return result.images.length ? 0 : 1;
  }
  const finder: ImageFinder = {
    search: (query, count) => search.search(query, count),
    found: (id) => known[id],
    download: (image) => search.download(image),
    preview: (image) => search.preview(image),
  };
  const add = async (folder: string, id: string, name: string, alt: string) =>
    (await addFoundImage(finder, resolve(folder), id, name, alt)).replace(
      "found by find_images in this session",
      "found by pnpm template:image find",
    );
  const added = (answer: string) => /^(?:Added|This image is already)/.test(answer);
  if (command === "use" && rest.length === 2 && existsSync(rest[1]!)) {
    // A list: one image a line, "<id> <name> <alternative text>"; blank lines and # comments left out.
    const [folder, list] = rest as [string, string];
    const lines = readFileSync(list, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    let failed = 0;
    for (const line of lines) {
      const [id, name, ...alt] = line.split(/\s+/);
      const answer = alt.length
        ? await add(folder, id!, name!, alt.join(" "))
        : `Not "<id> <name> <alternative text>": ${line}`;
      if (!added(answer)) failed++;
      console.log(`${added(answer) ? "ok  " : "FAIL"} ${name ?? line}: ${answer.split("\n")[0]}`);
    }
    console.log(`\n${lines.length - failed} of ${lines.length} added.`);
    return failed ? 1 : 0;
  }
  if (command === "use" && rest.length >= 4) {
    const [folder, id, name, ...alt] = rest as [string, string, string, ...string[]];
    const answer = await add(folder, id, name, alt.join(" "));
    console.log(answer);
    return added(answer) ? 0 : 1;
  }
  if (command === "generate") return generateMain(rest);
  console.error(
    'Usage: pnpm template:image find <words> | pnpm template:image use <template folder> <id> <name> "<alternative text>" | pnpm template:image use <template folder> <list file> | pnpm template:image generate <template folder> <name> "<prompt>" "<alternative text>" [--aspect 16:9] [--ref media/x.webp]… [--model openai/gpt-image-2]',
  );
  return 2;
}

/**
 * `pnpm template:image generate <folder> <name> "<prompt>" "<alt>"` (Q432):
 * an image generated as generate_image does in the app, into the template's
 * media/ with its model and prompt in place of credits. The key, GEMINI_API_KEY,
 * OPENAI_API_KEY or OPENROUTER_API_KEY, comes from the terminal or the repository's .env (Q438);
 * Gemini's model when both are set, unless `--model` names another.
 */
export async function generateMain(args: string[]): Promise<number> {
  const options = new Map<string, string[]>();
  const words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg.startsWith("--")) options.set(arg, [...(options.get(arg) ?? []), args[++i] ?? ""]);
    else words.push(arg);
  }
  const [folder, name, prompt, alt] = words;
  const aspect = (options.get("--aspect")?.[0] ?? "4:3") as ImageAspect;
  if (!folder || !name || !prompt || !alt || words.length > 4 || !IMAGE_ASPECTS.includes(aspect)) {
    console.error(
      `Usage: pnpm template:image generate <template folder> <name> "<prompt>" "<alternative text>" [--aspect ${IMAGE_ASPECTS.join("|")}] [--ref media/x.webp]… [--model ${IMAGE_MODELS.filter(
        (m) => m.account !== "vertex",
      )
        .map((m) => m.id)
        .join("|")}]`,
    );
    return 2;
  }
  const keys = {
    gemini: devKey("GEMINI_API_KEY"),
    openai: devKey("OPENAI_API_KEY"),
    openrouter: devKey("OPENROUTER_API_KEY"),
  };
  const model =
    options.get("--model")?.[0] ??
    IMAGE_MODELS.find((m) => m.default && m.account !== "vertex" && keys[m.account as keyof typeof keys])?.id;
  const known = IMAGE_MODELS.find((m) => m.id === model && m.account !== "vertex");
  if (!known) {
    console.error(
      model
        ? `${model} is not a model this command knows: ${IMAGE_MODELS.filter((m) => m.account !== "vertex")
            .map((m) => m.id)
            .join(", ")}.`
        : "Set GEMINI_API_KEY, OPENAI_API_KEY or OPENROUTER_API_KEY in the terminal or in the repository's .env to generate an image.",
    );
    return 2;
  }
  const references = options.get("--ref") ?? [];
  const made = imageModelForRequest(known.id, references.length);
  const { account, model: id } = splitImageModel(made);
  const key = keys[account as keyof typeof keys];
  if (!key) {
    console.error(
      `Set ${account.toUpperCase()}_API_KEY in the terminal or in the repository's .env for ${known.name}.`,
    );
    return 2;
  }
  const credentials = { account, key } as ImageCredentials;
  const answer = await generateIntoMedia(resolve(folder), made, { prompt, aspect, name, alt, references }, (request) =>
    generateImage(credentials, id, request),
  );
  const added = answer.startsWith("Generated and added");
  console.log(added ? answer.split(". Write")[0] : answer);
  return added ? 0 : 1;
}

/**
 * `pnpm template:snapshot`: the catalogue published at templates.spaka.app
 * (Q560) and the pictures of the versions an app of version `app` opens
 * (Q368), into `dir` (apps/desktop/templates-catalogue), shipped with the
 * packaged app (Q247), each picture at its path in the catalogue. Offline, a
 * snapshot taken earlier stays, with a warning.
 */
export async function snapshotMain(dir: string, app: string, url = TEMPLATES_URL): Promise<number> {
  const get = async (address: string) => {
    const answer = await fetch(address, { headers: { "user-agent": USER_AGENT } });
    if (!answer.ok) throw new Error(`${address}: HTTP ${answer.status}`);
    return Buffer.from(await answer.arrayBuffer());
  };
  let catalogue: PublishedCatalogue | undefined;
  const pictures = new Map<string, Buffer>();
  const started = Date.now();
  try {
    catalogue = parsePublished((await get(`${url}/${CATALOGUE_FILE}`)).toString("utf8"));
    if (!catalogue) throw new Error("The published catalogue is of a format this app does not read.");
    for (const t of compatibleEntries(catalogue, app))
      for (const path of [t.cover, t.hover]) if (path) pictures.set(path, await get(`${url}/${path}`));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (existsSync(join(dir, CATALOGUE_FILE))) {
      console.warn(`! The snapshot of the templates was kept as it was: ${message}`);
      return 0;
    }
    console.error(`✗ No snapshot of the templates: ${message}`);
    return 1;
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, CATALOGUE_FILE), `${JSON.stringify(catalogue, null, 2)}\n`);
  for (const [path, bytes] of pictures) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), bytes);
  }
  const ids = new Set(catalogue.templates.map((t) => t.id)).size;
  console.log(
    `✓ ${ids} templates, ${pictures.size} pictures for app ${app}, from ${url} in ${((Date.now() - started) / 1000).toFixed(1)} s, in ${dir}`,
  );
  return 0;
}

/**
 * `pnpm template:shoot <folder> --against <ref>`: the pages of the shoot of
 * `before` (the template at the ref) and of `after` (as it is), one by one;
 * 1 if one differs, its differing pixels in red in `diffs`.
 */
export async function compareMain(before: string, after: string, diffs: string, ref: string): Promise<number> {
  const pages = await comparePictures(before, after, diffs);
  if (!pages.length) {
    console.error("✗ Neither shoot has a page picture.");
    return 1;
  }
  for (const p of pages) {
    if (p.same) console.log(`✓ ${p.page}: the same${p.specks ? ` (${p.specks} specks of rendering let go)` : ""}`);
    else if (p.why === "pixels")
      console.log(`✗ ${p.page}: ${(p.share * 100).toFixed(3)}% of its pixels differ (${p.diff})`);
    else if (p.why === "size") console.log(`✗ ${p.page}: ${p.before} at ${ref}, ${p.after} now`);
    else console.log(`✗ ${p.page}: ${p.why === "missing before" ? `not at ${ref}` : "no longer there"}`);
  }
  const differing = pages.filter((p) => !p.same).length;
  console.log(
    differing
      ? `${differing} of ${pages.length} page pictures differ from ${ref}.`
      : `All ${pages.length} page pictures are the same as at ${ref}.`,
  );
  return differing ? 1 : 0;
}

export { testMain } from "./app-tests";
export { lighthouseMain } from "./lighthouse";
