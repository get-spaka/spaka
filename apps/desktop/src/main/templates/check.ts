// A template's checks (template:check, templates.test.ts): what makes it one
// Spaka can start a site from and an agent can adapt. Errors keep it out;
// warnings are for its author to read. The rules are those of Q231-Q243,
// ADR 0011 and ADR 0013, and the gallery's for its blocks, less the rule that
// nothing floats (Q256). What its packages are, as npm, OSV and deps.dev say,
// is checked online by check-packages.ts (Q542, Q546).

import { DatabaseSync } from "node:sqlite";
import {
  Datasources,
  DEFAULT_ACTION_LIMIT,
  DEFINITION_FILE,
  declaresSchedule,
  type FieldKind,
  importedSpecifiers,
  infoFile,
  KITS,
  type Kit,
  limitProblem,
  type ModuleKind,
  memorySource,
  moduleSpecifiers,
  modulesAmong,
  needsCredit,
  RECORDS_SCHEMA,
  Runtime,
  readLimit,
  readSchedule,
  readTimezone,
  type ServerHost,
  scheduleProblem,
  siteFieldOf,
  specifierPackage,
  TEST_RECORDS_DIR,
  timezoneProblem,
} from "@spaka/runtime";
import { applyMigrations, applySeeds } from "@spaka/runtime/node";
import { droppedFiles, FIXED_COLOUR } from "../gallery/rules";
import { lockfileOf } from "../packages/lockfile";
import { parseSkill } from "../skills/front-matter";
import { OPEN_LICENCES, olderVersion } from "./manifest";
import { guideSections, HOME, PAGES_SECTION, pageTypes, strayPageHeadings } from "./pages";
import { shotPages } from "./pictures";
import {
  BLOCKS,
  CHANGELOG,
  DESIGN_SKILL,
  GUIDE,
  pageName,
  readTemplate,
  TEMPLATE_ENTRIES,
  TEMPLATE_PACKAGE_SCOPE,
  TESTS,
  TEXT,
  type Template,
  type TemplateFiles,
  textSource,
} from "./reader";

export type TemplateCheck = { template?: Template; errors: string[]; warnings: string[] };

/** The app version that knows a site's packages (ADR 0013, Q543). */
export const PACKAGES_APP = "0.2.0";

/** What a template's package.json holds: its dependencies, and maybe these; in get-spaka/templates, its name and version for Changesets (Q758). */
const PACKAGE_FIELDS = new Set(["name", "version", "private", "type", "dependencies", "spaka"]);

/** The app version that serves a website written with Basecoat (ADR 0022, Q710). */
export const BASECOAT_APP = "0.2.0";

/** A version written as it is installed: never a range, a tag or a pre-release (Q546). */
export const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

/** GSAP, whose licence forbids tools competing with Webflow. */
export const GSAP = /^(?:gsap|@gsap\/.+|greensock|@greensock\/.+)$/i;

/** Field kinds an older app reads as text, and the app version that knows them (Q368). */
export const FIELD_KIND_APP: Partial<Record<FieldKind, string>> = { images: "0.2.0" };

/** The app version that keeps a generated image's model and prompt in place of its credits (Q428, Q432). */
export const GENERATED_APP = "0.2.0";

const MEDIA_LIMIT = 3 * 1024 * 1024;
const TOTAL_LIMIT = 50 * 1024 * 1024;

/**
 * Checks a template's files. `finished`: a template shipped or published,
 * which must also have its pictures.
 */
export async function checkTemplate(files: TemplateFiles, { finished = false } = {}): Promise<TemplateCheck> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const read = readTemplate(files);
  if ("problems" in read) return { errors: read.problems, warnings };
  const { template } = read;
  const { manifest } = template;
  const paths = [...files.keys()];
  const text = (path: string) => files.get(path)?.toString("utf8") ?? "";
  const under = (...dirs: string[]) => paths.filter((p) => dirs.some((d) => p.startsWith(`${d}/`)) && TEXT.test(p));

  // ---- what it holds ----------------------------------------------------------
  for (const top of new Set(paths.map((p) => p.split("/")[0]!)))
    if (!TEMPLATE_ENTRIES.has(top) && top !== CHANGELOG && top !== TESTS)
      warnings.push(`${top} is not part of a template: it is not copied into a site.`);
  for (const path of paths) {
    if (/\.(?:sh|command|exe|app|bat|cmd|ps1|dmg|pkg|node|dylib|so|dll|wasm)$/i.test(path))
      errors.push(`${path}: a template holds no programs.`);
    if (/\/(?:package\.json|pnpm-lock\.yaml)$/.test(path))
      errors.push(`${path}: a template's package.json and pnpm-lock.yaml are at its root.`);
    if (path === "scripts/libraries.json")
      errors.push(
        `${path} is no longer read: list its libraries in package.json, at their exact versions, and import them by their names (ADR 0013).`,
      );
    else if (path.startsWith("scripts/") && !/\.m?js$/.test(path))
      warnings.push(`${path}: scripts/ holds JavaScript modules only.`);
    if (path.startsWith("media/") && files.get(path)!.length > MEDIA_LIMIT)
      warnings.push(`${path} weighs more than 3 MB: make it lighter.`);
  }
  const total = [...files.values()].reduce((n, b) => n + b.length, 0);
  if (total > TOTAL_LIMIT)
    warnings.push(`The template weighs ${Math.round(total / 1024 / 1024)} MB: keep it under 50.`);
  for (const required of ["pages/index.liquid", "theme.css"])
    if (!files.has(required)) errors.push(`${required} is missing.`);
  if (!OPEN_LICENCES.includes(manifest.licence as (typeof OPEN_LICENCES)[number]) && !/^CC/i.test(manifest.licence))
    warnings.push(
      `template.json: licence "${manifest.licence}" is not an open licence Spaka knows (${OPEN_LICENCES.join(", ")}).`,
    );

  // ---- the app it needs (Q368) ------------------------------------------------
  for (const path of paths.filter((p) => p.endsWith(`/${DEFINITION_FILE}`))) {
    const definition = new Datasources(memorySource({ [`data/d/${DEFINITION_FILE}`]: text(path) })).get("d").definition;
    for (const kind of new Set(definition?.fields.map((f) => f.kind))) {
      const needed = FIELD_KIND_APP[kind];
      if (needed && olderVersion(manifest.app ?? "0.0.0", needed))
        errors.push(
          `${path}: the ${kind} field kind needs Spaka ${needed} or later: add "app": "${needed}" to template.json.`,
        );
    }
  }

  // ---- its kit (ADR 0022, Q710, Q715) -----------------------------------------
  errors.push(...kitProblems(files.get("package.json")?.toString("utf8"), manifest.category, manifest.app));
  if (manifest.category === "app" && kitOfManifest(files.get("package.json")?.toString("utf8")) !== "basecoat")
    warnings.push(
      'An app is written with Basecoat (Q710): add "spaka": { "kit": "basecoat" } to package.json, and write its pages with Basecoat\'s components.',
    );

  // ---- its packages (ADR 0013, Q542, Q546) -----------------------------------
  const declared = packagesProblems(files, errors);
  // A template published from get-spaka/templates: its package's name and version (Q758); an imported one may differ.
  if (finished)
    errors.push(...packageVersionProblems(files.get("package.json")?.toString("utf8"), manifest.id, manifest.version));
  if (declared.size && olderVersion(manifest.app ?? "0.0.0", PACKAGES_APP))
    errors.push(
      `package.json: packages need Spaka ${PACKAGES_APP} or later: add "app": "${PACKAGES_APP}" to template.json.`,
    );
  const imported = new Set<string>();
  for (const path of paths.filter((p) => /^scripts\/.+\.m?js$/.test(p))) {
    const src = text(path);
    for (const specifier of importedSpecifiers(src)) {
      const named = specifierPackage(specifier);
      if (!named) errors.push(`${path}: "${specifier}" is not the name of a package, nor a path inside one.`);
      else if (!declared.has(named.name))
        errors.push(`${path} imports ${named.name}, which package.json does not list.`);
      else imported.add(named.name);
    }
    for (const address of moduleSpecifiers(src).filter((s) => /^[a-z][a-z0-9+.-]*:/i.test(s)))
      errors.push(
        `${path}: ${address} is imported from an address: list the package in package.json and import it by its name.`,
      );
  }
  const server = serverModules(files, declared, imported, errors, warnings);
  if (Object.keys(server).length && olderVersion(manifest.app ?? "0.0.0", PACKAGES_APP))
    errors.push(
      `server/: server modules need Spaka ${PACKAGES_APP} or later: add "app": "${PACKAGES_APP}" to template.json.`,
    );
  for (const name of declared.keys())
    if (!imported.has(name)) warnings.push(`package.json lists ${name}, which no script imports: remove it.`);

  // ---- it renders -------------------------------------------------------------
  // Its server modules (Q511) do not run here: each {% load %} answers nothing,
  // as when the service it calls does not answer, which a page must read well
  // without. The preview runs them, in template:shoot.
  const source = textSource(files);
  const tests = textSource(files, `${TEST_RECORDS_DIR}/`);
  const runtime = new Runtime(source, {
    repair: false,
    trace: false,
    testRecords: tests,
    server: silentServer(server),
  });
  const routes = runtime.routes();
  for (const { route, file } of routes) {
    const result = await runtime.renderRoute(route);
    if (result.status !== 200) errors.push(`${file} (${route}) does not render: status ${result.status}.`);
    for (const note of result.notes) errors.push(`${note.file} (${route}): ${note.note}`);
  }
  for (const note of runtime.pageNotes()) errors.push(`${note.file}: ${note.note}`);
  for (const name of runtime.data.names()) {
    const ds = runtime.data.get(name);
    for (const note of ds.notes) errors.push(`${note.file}: ${note.note}`);
    for (const problem of ds.problems) errors.push(`${problem.file}: ${problem.problems.join("; ")}`);
  }
  for (const path of paths) {
    const name = /^fragments\/([\w-]+)\.liquid$/.exec(path)?.[1];
    if (!name) continue;
    for (const note of (await runtime.renderFragment(name, { params: {} })).notes)
      warnings.push(`${note.file} (rendered with no record): ${note.note}`);
  }

  // ---- its templates and texts ------------------------------------------------
  const templates = under("pages", "parts", "fragments", BLOCKS).filter((p) => p.endsWith(".liquid"));
  for (const path of templates) {
    const src = text(path);
    if (/<script\b|<style\b|<link\b/i.test(src))
      errors.push(`${path}: no <script>, <style> or <link> tags; Spaka adds the site's scripts and stylesheet.`);
    if (/\sdata-theme\s*=/.test(src)) errors.push(`${path}: no data-theme attribute; the theme is theme.css.`);
    if (/lorem ipsum/i.test(src)) warnings.push(`${path}: lorem ipsum; a template's texts read as a real site's.`);
  }

  // ---- colors from the theme (Q234) ------------------------------------------
  for (const path of [...templates, ...under("data", BLOCKS).filter((p) => p.endsWith(".md"))]) {
    const fixed = FIXED_COLOUR.exec(text(path))?.[0];
    if (fixed)
      errors.push(`${path}: "${fixed.trim()}" is a color of its own; use the theme's (primary, base-content…).`);
    for (const m of text(path).matchAll(/\sstyle\s*=\s*"([^"]*)"/g))
      for (const found of fixedColors(m[1]!)) errors.push(`${path}: style="…${found}…" is a color of its own.`);
  }
  for (const path of under("styles").filter((p) => p.endsWith(".css")))
    for (const found of fixedColors(text(path)))
      errors.push(`${path}: ${found} is a color of its own; use the theme's variables (var(--color-primary)…).`);

  // ---- nothing from outside ---------------------------------------------------
  const remote =
    /<(?:img|source|video|audio|iframe)\b[^>]*\s(?:src|srcset|poster)\s*=\s*["']?https?:|\burl\(\s*["']?https?:|@import\s+(?:url\(\s*)?["']?https?:/i;
  for (const path of under("pages", "parts", "fragments", "data", "styles", BLOCKS)) {
    const found = remote.exec(text(path))?.[0];
    if (found) errors.push(`${path}: "${found}…" is taken from another site; put the file in media/ (or fonts/).`);
  }

  // ---- images and their credits (Q231) ---------------------------------------
  for (const { path, credit, generated } of template.credits) {
    if (!/\.(?:jpe?g|png|webp|gif|avif|svg|mp4|webm)$/i.test(path)) continue;
    if (generated && !credit) {
      // A generated image has no licence to credit: its model and prompt say how it was made.
      if (
        typeof generated.model !== "string" ||
        !generated.model ||
        typeof generated.prompt !== "string" ||
        !generated.prompt.trim()
      )
        errors.push(`${path} is generated: ${infoFile(path)} gives the model and the prompt it was generated with.`);
      if (olderVersion(manifest.app ?? "0.0.0", GENERATED_APP))
        errors.push(
          `${path} is generated: it needs Spaka ${GENERATED_APP} or later: add "app": "${GENERATED_APP}" to template.json.`,
        );
    } else if (!credit?.license) {
      errors.push(`${path} has no credit: ${infoFile(path)} gives its licence, its author and where it was found.`);
      continue;
    } else {
      if (/\bnc\b|\bnd\b|non-?commercial|no-?deriv/i.test(credit.license))
        errors.push(
          `${path}: ${credit.license} forbids a business site or changes; take an image under CC0, CC BY or CC BY-SA.`,
        );
      if (needsCredit(credit.license) && !credit.author) errors.push(`${path}: ${credit.license} asks for its author.`);
    }
    const info = text(infoFile(path));
    if (/\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(path) && !/"alt"\s*:\s*"[^"]/.test(info))
      warnings.push(`${path} has no alternative text in ${infoFile(path)}.`);
  }

  // ---- scripts (ADR 0011) -----------------------------------------------------
  const modules = paths.filter((p) => /^scripts\/[^/]+\.m?js$/.test(p));
  for (const path of modules) {
    const src = text(path);
    if (
      !/export\s+(?:async\s+)?function\s+start\b|export\s+(?:const|let|var)\s+start\b|export\s*\{[^}]*\bstart\b/.test(
        src,
      )
    )
      errors.push(`${path}: a module exports start(root), which Spaka calls.`);
    const elsewhere = [...src.matchAll(/["'`](https?:\/\/[^"'`\s]+)/g)]
      .map((m) => m[1]!)
      .filter((url) => !/^https?:\/\/(?:www\.)?w3\.org\//.test(url));
    for (const url of new Set(elsewhere)) warnings.push(`${path} reaches ${url}: a site takes nothing from outside.`);
    if (/\banimate\s*\([^)]*\btransform\s*:\s*["']none["']/.test(src))
      warnings.push(
        `${path}: Motion turns transform "none" into a transform that shrinks the element to nothing: animate y: [24, 0].`,
      );
    if (/\banimate\b|inView|scroll\(|requestAnimationFrame|new Lenis/.test(src) && !/prefers-reduced-motion/.test(src))
      warnings.push(`${path} moves the page: leave the movement out under prefers-reduced-motion.`);
  }
  for (const path of under("styles").filter((p) => p.endsWith(".css"))) {
    const css = text(path).replace(/\/\*[\s\S]*?\*\//g, "");
    if (/\b(?:animation|transition)\s*:/.test(css) && !/prefers-reduced-motion/.test(css))
      warnings.push(`${path} animates: wrap its animations in @media (prefers-reduced-motion: no-preference).`);
    if (/(?:^|[;{\s])(?:opacity\s*:\s*0(?:\.0+)?\s*[;}]|visibility\s*:\s*hidden)/.test(stripKeyframes(css)))
      warnings.push(
        `${path} hides something: if a script shows it, set the hidden state from the script, or edit mode shows it hidden.`,
      );
  }

  // ---- design notes (Q239) ----------------------------------------------------
  const notes = `${DESIGN_SKILL(manifest.id)}/SKILL.md`;
  if (!files.has(notes)) errors.push(`${notes} is missing: the design notes the agent reads before adapting it.`);
  else {
    const skill = parseSkill(text(notes));
    if ("problem" in skill) errors.push(`${notes}: ${skill.problem}`);
    else if (skill.name !== `${manifest.id}-design`) errors.push(`${notes}: its name is ${manifest.id}-design.`);
  }

  // ---- its guide (Q299, Q304, Q306) -----------------------------------------
  if (!files.has(GUIDE))
    warnings.push(
      `${GUIDE} is missing: the guide the agent reads to adapt it (what it is, how it is made, how to adapt it, and under "${PAGES_SECTION}" a section per page type).`,
    );
  else if (!new RegExp(`^${PAGES_SECTION}\\s*$`, "m").test(text(GUIDE)))
    warnings.push(
      `${GUIDE} has no "${PAGES_SECTION}" section: a "### Name (\`/route\`)" section per page type, the home page first, each saying what the page shows, its choices and what to change when it is removed.`,
    );
  else {
    const sections = guideSections(text(GUIDE));
    const types = pageTypes(paths);
    for (const type of types)
      if (!sections.pages.some((p) => p.route === type.route))
        warnings.push(
          `${GUIDE} has no section for ${type.route} under "${PAGES_SECTION}" (${type.files.join(", ")}): add "### Name (\`${type.route}\`)".`,
        );
    for (const page of sections.pages)
      if (!types.some((t) => t.route === page.route))
        warnings.push(
          `${GUIDE}: "${page.name}" (${page.route}) is no page type of the template: its pages are pages/${page.route.slice(1)}… .`,
        );
    for (const heading of strayPageHeadings(text(GUIDE)))
      warnings.push(
        `${GUIDE}: "${heading.trim()}" under "${PAGES_SECTION}" does not name its page type: "### Name (\`/route\`)".`,
      );
    if (sections.pages.length && sections.pages[0]!.route !== HOME)
      warnings.push(
        `${GUIDE}: the home page's section (\`/\`) comes first under "${PAGES_SECTION}": it is adapted first.`,
      );
  }

  // ---- its blocks (Q235) ------------------------------------------------------
  const blockFolders = new Set(
    paths.filter((p) => p.startsWith(`${BLOCKS}/`)).map((p) => p.split("/").slice(1, 3).join("/")),
  );
  const readFolders = template.blocks.map((b) => `${b.kind}/${b.id}`);
  for (const folder of blockFolders)
    if (!readFolders.includes(folder)) {
      const id = folder.split("/")[1];
      errors.push(`${BLOCKS}/${folder}: ${skippedProblem(files, folder) ?? `not a block (${id})`}`);
    }
  for (const b of template.blocks) {
    if (!new RegExp(`^${b.kind}-[a-z0-9-]+$`).test(b.id))
      errors.push(`${BLOCKS}/${b.kind}/${b.id}: its id starts with ${b.kind}-.`);
    if (b.synonyms.length < 4)
      warnings.push(`${BLOCKS}/${b.kind}/${b.id}: give it four synonyms or more, English and French.`);
    const page = "pages/spaka-block-check.liquid";
    const dropped = droppedFiles(b);
    const overlay: Record<string, string> = {};
    for (const [path, value] of Object.entries(dropped)) {
      if (path === "pages/index.liquid") overlay[page] = value;
      else if (!path.startsWith("data/") || !files.has(`data/${b.data?.name}/_datasource.yaml`)) overlay[path] = value;
    }
    const checking = new Runtime(
      {
        read: (path) => overlay[path] ?? source.read(path),
        list: (dir) =>
          [...new Set([...source.list(dir), ...Object.keys(overlay).filter((p) => p.startsWith(`${dir}/`))])].sort(),
      },
      { repair: false, trace: false, testRecords: tests, server: silentServer(server) },
    );
    for (const note of (await checking.renderRoute("/spaka-block-check")).notes)
      errors.push(`${BLOCKS}/${b.kind}/${b.id}, dropped into a page: ${note.note}`);
  }

  // ---- its pictures -----------------------------------------------------------
  const missing: string[] = [];
  if (!template.pictures.cover) missing.push("pictures/cover.webp");
  if (!template.pictures.hover) missing.push("pictures/hover.webp");
  for (const { route } of shotPages(files)) {
    const shot = template.pictures.pages.find((p) => p.page === pageName(route));
    if (!shot?.desktop || !shot.phone) missing.push(`pictures/pages/${pageName(route)}-{desktop,phone}.webp`);
  }
  if (missing.length)
    (finished ? errors : warnings).push(`Its pictures are missing (${missing.join(", ")}): run pnpm template:shoot.`);

  // ---- its history (Q560) -----------------------------------------------------
  if (finished) errors.push(...changelogProblems(files.get(CHANGELOG)?.toString("utf8"), manifest.version));

  return { template, errors, warnings };
}

/**
 * The types a CHANGELOG.md line starts with (Q561): Conventional Commits'.
 */
export const CHANGE_TYPES = ["feat", "fix", "style", "refactor", "perf", "docs", "chore"] as const;

/** `- fix: …`, `- feat(menu): …`, `- refactor!: …`; a line indented under it continues it. */
const CHANGE_LINE = new RegExp(`^- (${CHANGE_TYPES.join("|")})(\\([a-z0-9-]+\\))?!?: \\S`);

/** The heading Changesets puts over an entry's lines (Q758). */
const CHANGES_HEADING = /^### (Major|Minor|Patch) Changes$/;

/**
 * A template's CHANGELOG.md (Q560, Q561): "## <version>" per version, the
 * newest first, the one template.json says among them; each entry lines of
 * `- <type>: what changes`, the type one of Conventional Commits'.
 */
export function changelogProblems(text: string | undefined, version: string): string[] {
  const add = `add "## ${version}" at its top, with a line "- fix: what this version changes" (or feat, style, refactor, perf, docs, chore)`;
  if (text === undefined) return [`${CHANGELOG} is missing: ${add} (Q560).`];
  const problems: string[] = [];
  const entries: { version: string; lines: string[] }[] = [];
  for (const part of text.split(/^## /m).slice(1)) {
    const [heading = "", ...body] = part.split("\n");
    entries.push({ version: heading.trim(), lines: body.filter((l) => l.trim()) });
  }
  if (!entries.length) return [`${CHANGELOG} has no entry: ${add}.`];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!EXACT_VERSION.test(entry.version)) {
      problems.push(`${CHANGELOG}: "## ${entry.version}" is not a version such as 1.0.0.`);
      continue;
    }
    if (seen.has(entry.version)) problems.push(`${CHANGELOG}: ${entry.version} has two entries.`);
    else if (!entry.lines.length) problems.push(`${CHANGELOG}: the entry for ${entry.version} says nothing.`);
    seen.add(entry.version);
    // Each line a change; a line indented under one continues it; Changesets' headings between them (Q758).
    const lines = entry.lines.filter((line) => !CHANGES_HEADING.test(line.trim()));
    if (!lines.length && entry.lines.length)
      problems.push(`${CHANGELOG}: the entry for ${entry.version} says nothing.`);
    for (const [i, line] of lines.entries())
      if (!CHANGE_LINE.test(line) && !(i > 0 && /^\s{2,}\S/.test(line)))
        problems.push(
          `${CHANGELOG}, ${entry.version}: "${line.trim().slice(0, 60)}" is not a line "- <type>: what changes", the type one of ${CHANGE_TYPES.join(", ")} (Q561).`,
        );
  }
  if (!seen.has(version)) problems.push(`${CHANGELOG} has no entry for ${version}: ${add}.`);
  else if (entries[0]!.version !== version)
    problems.push(`${CHANGELOG}: the entry for ${version}, the version of template.json, comes first.`);
  return problems;
}

/**
 * Its package.json and lockfile, as Spaka installs them (Q546): the
 * dependencies only, each at its exact version, never GSAP, and the lockfile
 * pnpm wrote for them. The packages it lists, by name and version; the
 * problems go into `errors`.
 */
/** The exports a server module has, read from its text: `export async function load`, `export const route = …`. */
const MODULE_EXPORT = /\bexport\s+(?:async\s+)?(?:function\s*\*?\s*|(?:const|let|var)\s+)(load|action|route|task)\b/g;
/** A task's schedule and zone, as its module exports them (Q653, Q654): `export const schedule = "0 9 * * *"`. */
const MODULE_SCHEDULE = /\bexport\s+const\s+schedule\s*(?::\s*string\s*)?=\s*(["'`])([^"'`]*)\1/;
const MODULE_TIMEZONE = /\bexport\s+const\s+timezone\s*(?::\s*string\s*)?=\s*(["'`])([^"'`]*)\1/;
/** An action's limit, as its module exports it: `export const limit = "30/10m"`. */
const MODULE_LIMIT = /\bexport\s+const\s+limit\s*(?::\s*string\s*)?=\s*(["'`])([^"'`]*)\1/;

/**
 * A template's server modules (Q511), by name with the kinds they export;
 * their imports checked as a script's are, a package they import counting as
 * one the template uses, and each file of their own imported with its
 * extension, as Spaka runs TypeScript as it is.
 */
function serverModules(
  files: TemplateFiles,
  declared: Map<string, string>,
  imported: Set<string>,
  errors: string[],
  warnings: string[],
): Record<string, ModuleKind[]> {
  const inServer = [...files.keys()].filter((p) => p.startsWith("server/"));
  const sources = inServer.filter((p) => /\.(?:m?[jt]s)$/.test(p));
  for (const path of inServer)
    if (!sources.includes(path) && !/^server\/(?:migrations|seeds)\/[^/]+\.sql$/.test(path))
      warnings.push(
        `${path}: server/ holds modules (.ts, .js), migrations (migrations/*.sql) and seeds (seeds/*.sql) only.`,
      );
  // The migrations, then the seeds, on a new database, as the preview plays them (Q636).
  const sqlIn = (dir: string) =>
    inServer
      .filter((p) => p.startsWith(`server/${dir}/`) && /^[^/]+\.sql$/.test(p.slice(`server/${dir}/`.length)))
      .sort()
      .map((p) => ({ name: p.slice(`server/${dir}/`.length), sql: files.get(p)!.toString("utf8") }));
  const migrations = sqlIn("migrations");
  const seeds = sqlIn("seeds");
  if (migrations.length || seeds.length) {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(RECORDS_SCHEMA);
      const migrated = applyMigrations(db, migrations);
      if (migrated.error)
        errors.push(`server/migrations/${migrated.error.name}: it fails on a new database: ${migrated.error.message}.`);
      const seeded = applySeeds(db, true, migrated, seeds);
      if (seeded.error)
        errors.push(
          `server/seeds/${seeded.error.name}: it fails on a new database, after the migrations: ${seeded.error.message}.`,
        );
    } finally {
      db.close();
    }
  }
  for (const path of sources) {
    const src = files.get(path)!.toString("utf8");
    for (const specifier of moduleSpecifiers(src)) {
      if (/^node:/.test(specifier)) continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(specifier))
        errors.push(
          `${path}: ${specifier} is imported from an address: list the package in package.json and import it by its name.`,
        );
      else if (/^\.\.?\//.test(specifier)) {
        if (!/\.(?:m?[jt]s|json)$/.test(specifier))
          errors.push(`${path} imports "${specifier}" without its extension: write "${specifier}.ts" (or .js).`);
      } else {
        const named = specifierPackage(specifier);
        if (!named) errors.push(`${path}: "${specifier}" is not the name of a package, nor a path inside one.`);
        else if (!declared.has(named.name))
          errors.push(`${path} imports ${named.name}, which package.json does not list.`);
        else imported.add(named.name);
      }
    }
  }
  const modules: Record<string, ModuleKind[]> = {};
  for (const [name, file] of Object.entries(
    modulesAmong(sources.filter((p) => !p.slice(7).includes("/")).map((p) => p.slice(7))),
  )) {
    const src = files.get(`server/${file}`)!.toString("utf8");
    modules[name] = [...new Set([...src.matchAll(MODULE_EXPORT)].map((m) => m[1] as ModuleKind))];
    // An action's limit, read as Spaka reads it (Q633).
    const limit = MODULE_LIMIT.exec(src);
    if (limit && !readLimit(limit[2])) errors.push(`server/${file}: ${limitProblem(name, limit[2])}.`);
    else if (limit && !modules[name]!.includes("action"))
      warnings.push(`server/${file}: its limit counts an action's sends, and it exports no action.`);
    // A task's schedule and zone, read as Spaka reads them (Q653, Q654).
    const schedule = MODULE_SCHEDULE.exec(src);
    const timezone = MODULE_TIMEZONE.exec(src);
    if (modules[name]!.includes("task") && !declaresSchedule(src))
      errors.push(`server/${file} exports a task but no schedule: add export const schedule = "0 9 * * *".`);
    if (schedule && !readSchedule(schedule[2])) errors.push(`server/${file}: ${scheduleProblem(name, schedule[2])}.`);
    if (timezone && !readTimezone(timezone[2])) errors.push(`server/${file}: ${timezoneProblem(name, timezone[2])}.`);
  }
  return modules;
}

/** Server modules that answer nothing, as when the service a load calls does not answer. */
function silentServer(modules: Record<string, ModuleKind[]>): ServerHost {
  const needed = (name: string, kind: ModuleKind) => {
    const kinds = Object.hasOwn(modules, name) ? modules[name] : undefined;
    if (!kinds) throw new Error(`there is no server module named ${name} (server/${name}.ts or .js)`);
    if (!kinds.includes(kind)) throw new Error(`server/${name} exports no ${kind} function`);
  };
  return {
    kinds: async (name) => (Object.hasOwn(modules, name) ? modules[name] : undefined),
    load: async (name) => needed(name, "load"),
    action: async (name) => {
      needed(name, "action");
      return { problems: ["server modules do not run in the checks"] };
    },
    route: async (name) => {
      needed(name, "route");
      return new Response("server modules do not run in the checks", { status: 503 });
    },
    limit: async (name) => {
      needed(name, "action");
      return DEFAULT_ACTION_LIMIT;
    },
    task: async (name) => needed(name, "task"),
    schedule: async (name) => {
      needed(name, "task");
      return { schedule: "0 9 * * *" };
    },
  };
}

/** The kit a template's package.json names, daisyUI when it names none or does not read. */
function kitOfManifest(text: string | undefined): Kit {
  try {
    return siteFieldOf(text === undefined ? undefined : JSON.parse(text)).kit;
  } catch {
    return "daisyui";
  }
}

/**
 * What a template's `spaka` field may hold (Q715): its kit alone, since the
 * plugins' settings are a maker's; Basecoat for an app's, and the app
 * version that serves it.
 */
export function kitProblems(text: string | undefined, category: string, app: string | undefined): string[] {
  let field: unknown;
  try {
    field = text === undefined ? undefined : (JSON.parse(text) as { spaka?: unknown }).spaka;
  } catch {
    return [];
  }
  if (field === undefined) return [];
  if (!field || typeof field !== "object" || Array.isArray(field))
    return ['package.json: "spaka" is an object, such as { "kit": "basecoat" }.'];
  const problems: string[] = [];
  for (const key of Object.keys(field))
    if (key !== "kit")
      problems.push(
        `package.json: "spaka" holds "${key}": a template's says its kit alone; the plugins' settings are the maker's.`,
      );
  const kit = (field as { kit?: unknown }).kit;
  if (kit !== undefined && !KITS.includes(kit as Kit))
    problems.push(`package.json: "${String(kit)}" is not a kit: basecoat, or none for daisyUI.`);
  if (kit === "basecoat" && category !== "app")
    problems.push("package.json: Basecoat is an app's kit (Q710): a website is written with daisyUI.");
  if (kit === "basecoat" && olderVersion(app ?? "0.0.0", BASECOAT_APP))
    problems.push(
      `package.json: Basecoat needs Spaka ${BASECOAT_APP} or later: add "app": "${BASECOAT_APP}" to template.json.`,
    );
  return problems;
}

/**
 * In get-spaka/templates, a template's package.json names it
 * `@spaka-templates/<id>` and holds its version, which Changesets makes and
 * template.json repeats (Q758). Both are optional: a template made elsewhere
 * has neither.
 */
export function packageVersionProblems(text: string | undefined, id: string, version: string): string[] {
  let json: { name?: unknown; version?: unknown };
  try {
    json = text === undefined ? {} : JSON.parse(text);
  } catch {
    return [];
  }
  if (!json || typeof json !== "object") return [];
  const problems: string[] = [];
  if (
    typeof json.name === "string" &&
    json.name.startsWith(TEMPLATE_PACKAGE_SCOPE) &&
    json.name !== `${TEMPLATE_PACKAGE_SCOPE}${id}`
  )
    problems.push(
      `package.json: its name is ${TEMPLATE_PACKAGE_SCOPE}${id}, after template.json's id, not ${json.name}.`,
    );
  if (json.version !== undefined && json.version !== version)
    problems.push(
      `package.json: version ${JSON.stringify(json.version)}, template.json ${version}: the two are the same, as the pull request "chore: release" makes them (Q758).`,
    );
  return problems;
}

function packagesProblems(files: TemplateFiles, errors: string[]): Map<string, string> {
  const declared = new Map<string, string>();
  const manifest = files.get("package.json")?.toString("utf8");
  const lock = files.get("pnpm-lock.yaml")?.toString("utf8");
  if (manifest === undefined) {
    if (lock !== undefined) errors.push("pnpm-lock.yaml without a package.json: remove it.");
    return declared;
  }
  let json: unknown;
  try {
    json = JSON.parse(manifest);
  } catch (error) {
    errors.push(`package.json is not JSON: ${error instanceof Error ? error.message : error}`);
    return declared;
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    errors.push("package.json: an object, with its dependencies, is expected.");
    return declared;
  }
  for (const key of Object.keys(json))
    if (!PACKAGE_FIELDS.has(key))
      errors.push(
        `package.json: "${key}": a template's package.json holds its dependencies only, with name, version, private, type and its kit.`,
      );
  const dependencies = (json as { dependencies?: unknown }).dependencies ?? {};
  if (typeof dependencies !== "object" || Array.isArray(dependencies) || dependencies === null) {
    errors.push("package.json: dependencies is an object, each package's name with its version.");
    return declared;
  }
  for (const [name, version] of Object.entries(dependencies)) {
    if (!specifierPackage(name) || name.includes("/") !== name.startsWith("@"))
      errors.push(`package.json: "${name}" is not a package's name.`);
    else if (GSAP.test(name))
      errors.push(`package.json: ${name}: never GSAP, whose licence forbids tools competing with Webflow.`);
    else if (typeof version !== "string" || !EXACT_VERSION.test(version))
      errors.push(`package.json: ${name}: its exact version, such as 1.2.3, not ${JSON.stringify(version)}.`);
    else declared.set(name, version);
  }
  if (!Object.keys(dependencies).length) return declared;
  if (lock === undefined) {
    errors.push("pnpm-lock.yaml is missing: install the packages with pnpm template:install, which writes it.");
    return declared;
  }
  if (!/^lockfileVersion:\s*'?9\./m.test(lock))
    errors.push("pnpm-lock.yaml: lockfile format 9 is expected, as Spaka's pnpm writes it.");
  const { direct } = lockfileOf(lock);
  const locked = new Map(direct.filter((d) => d.field === "dependencies").map((d) => [d.name, d]));
  const differs = [
    ...[...declared]
      .filter(
        ([name, version]) =>
          locked.get(name)?.specifier !== version || locked.get(name)?.version.replace(/\(.*$/, "") !== version,
      )
      .map(([name]) => name),
    ...[...locked.keys()].filter((name) => !(name in dependencies)),
    ...direct.filter((d) => d.field !== "dependencies").map((d) => d.name),
  ];
  if (differs.length)
    errors.push(
      `pnpm-lock.yaml does not say what package.json does (${[...new Set(differs)].join(", ")}): install the packages again with pnpm template:install.`,
    );
  return declared;
}

/** Why a block folder was not read, as readBlocks says. */
function skippedProblem(files: TemplateFiles, folder: string): string | undefined {
  if (!files.has(`${BLOCKS}/${folder}/block.json`)) return "block.json is missing";
  if (!files.has(`${BLOCKS}/${folder}/block.liquid`)) return "block.liquid is missing";
  try {
    JSON.parse(files.get(`${BLOCKS}/${folder}/block.json`)!.toString("utf8"));
  } catch (error) {
    return `block.json is not JSON: ${error instanceof Error ? error.message : error}`;
  }
  return undefined;
}

function stripKeyframes(css: string): string {
  let out = css;
  for (;;) {
    const at = out.search(/@keyframes\b/);
    if (at < 0) return out;
    let depth = 0;
    let end = out.indexOf("{", at);
    if (end < 0) return out.slice(0, at);
    for (; end < out.length; end++) {
      if (out[end] === "{") depth++;
      else if (out[end] === "}" && --depth === 0) break;
    }
    out = out.slice(0, at) + out.slice(end + 1);
  }
}

/** Color properties, where a named color is a color. */
const COLOR_PROPERTY =
  /^(?:--[\w-]+|color|background(?:-color|-image)?|border(?:-[\w-]+)?|outline(?:-color)?|fill|stroke|(?:box|text)-shadow|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?|filter|stop-color|flood-color|lighting-color)$/;
const NAMED =
  /\b(?:white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|gold|navy|teal|maroon|olive|lime|aqua|fuchsia|cyan|magenta|brown|beige|ivory|coral|salmon|tomato|crimson|indigo|violet|khaki|lavender|turquoise)\b/i;

/**
 * The colors of their own in CSS declarations: #hex, rgb(), oklch()… and named
 * colors. A color made from the theme's (`oklch(from var(--color-primary) l c h / 0.5)`,
 * `color-mix(in oklch, var(--color-primary), transparent)`) is the theme's.
 */
export function fixedColors(css: string): string[] {
  const found: string[] = [];
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of plain.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const property = m[1]!.toLowerCase();
    const value = m[2]!.replace(/url\([^)]*\)/gi, "").replace(/var\(\s*--[\w-]+/g, "var(");
    const hex = /#[0-9a-f]{3,8}\b/i.exec(value)?.[0];
    const fn = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?!from\b)[^)]*\)/i.exec(value)?.[0];
    // A quoted name ("Red Hat Mono") is a font's, not a color.
    const named = COLOR_PROPERTY.test(property) ? NAMED.exec(value.replace(/"[^"]*"|'[^']*'/g, '""'))?.[0] : undefined;
    for (const color of [hex, fn, named]) if (color) found.push(`${property}: ${color}`);
  }
  return found;
}
