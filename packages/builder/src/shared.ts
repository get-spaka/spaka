/// <reference path="./daisyui.d.ts" />
// What the builders share: the pages and fragments rendered once, the WebP
// copies of the images they show (Q156), the Tailwind stylesheet compiled
// from the classes used, htmx, and the files copied as they are.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join } from "node:path";
import {
  ALERT_CLASSES,
  ASSETS,
  attributeOf,
  BASECOAT_JS,
  bridgeCss,
  copyAddress,
  DEFAULT_ACTION_LIMIT,
  daisyuiBelowComponents,
  declaresSchedule,
  iconAddress,
  imagesIn,
  infoFile,
  type Kit,
  kitOf,
  LAYER_ORDER,
  modulesAmong,
  openingTags,
  type ProjectSource,
  type PublishedServer,
  type PublishedTask,
  Runtime,
  type ServerHost,
  SPAKA_ICON,
  START_JS,
  START_SCRIPT,
  siteAssets,
  systemTimezone,
  TAILWIND_THEME,
  themeStyle,
  triggerOf,
  withFallbackFamilies,
} from "@spaka/runtime";
import { compile } from "tailwindcss";
import { cssWithBasePath, htmlWithBasePath, normalBasePath } from "./base-path.ts";
import { basecoatTailwind } from "./basecoat.ts";
import type {
  BuildIO,
  BuildOptions,
  BuildProject,
  ImageCopies,
  ManifestEntry,
  Reason,
  ServerTarget,
  SiteNeeds,
} from "./builder.ts";
import { fontFallbacks } from "./fonts.ts";
import { minifyCss } from "./minify.ts";

const resolveFrom = createRequire(import.meta.url);

/** The widths of an image's WebP copies, never wider than the image (Q156). */
export const IMAGE_WIDTHS = [480, 960, 1600, 2400];

/**
 * Writes files under a folder and remembers them, relative to the export's
 * folder, each with its fingerprint (ADR 0018). A file written twice keeps
 * its last content.
 */
export class Output {
  constructor(
    private readonly root: string,
    private readonly prefix = "",
    readonly files: string[] = [],
    readonly manifest: Record<string, ManifestEntry> = {},
    /** The base path (Q586): the pages and stylesheets written get it in front of their addresses. */
    private readonly basePath?: string,
  ) {}
  /** The same output, writing under a subfolder (public/). */
  under(folder: string): Output {
    return new Output(this.root, `${this.prefix}${folder}/`, this.files, this.manifest, this.basePath);
  }
  write(rel: string, given: string | Buffer) {
    const path = this.prefix + rel;
    const content = this.basePath ? withBasePath(path, given, this.basePath) : given;
    const abs = join(this.root, path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
    const bytes = typeof content === "string" ? Buffer.from(content) : content;
    if (!(path in this.manifest)) this.files.push(path);
    this.manifest[path] = {
      sha256: createHash("sha256").update(bytes).digest("hex"),
      size: bytes.length,
      type: contentType(path),
    };
  }
}

/** A page's or a stylesheet's addresses under the base path; any other file as it is. */
function withBasePath(path: string, content: string | Buffer, base: string): string | Buffer {
  const ext = extname(path).toLowerCase();
  if (ext !== ".html" && ext !== ".css") return content;
  const text = typeof content === "string" ? content : content.toString("utf8");
  return ext === ".html" ? htmlWithBasePath(text, base) : cssWithBasePath(text, base);
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".jsonc": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml",
  ".ics": "text/calendar; charset=utf-8",
  ".sql": "application/sql",
  ".yaml": "text/yaml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wasm": "application/wasm",
};

/** The type a file is served with, by its extension; text for the files with none (.env, Dockerfile…). */
export function contentType(path: string): string {
  const ext = extname(path).toLowerCase();
  return ext ? (TYPES[ext] ?? "application/octet-stream") : "text/plain; charset=utf-8";
}

export type RenderedFile = { rel: string; html: string; file: string; datasources: string[] };

/**
 * Every page (a record's page and the credits page among them) and every
 * fragment, rendered once; their loads run by the server given (ADR 0014).
 */
export async function renderSite(source: ProjectSource, server?: ServerHost, io?: BuildIO) {
  const runtime = new Runtime(source, { repair: false, trace: false, ...(server ? { server } : {}) });
  const warnings: string[] = [];
  const pages: (RenderedFile & { route: string })[] = [];
  const routes = runtime.routes();
  const fragmentFiles = source.list("fragments").filter((f) => /^fragments\/([\w-]+)\.liquid$/.test(f));
  const total = routes.length + fragmentFiles.length;
  let done = 0;
  const rendered = () => io?.onProgress?.("pages", ++done, total);
  io?.onProgress?.("pages", 0, total);
  for (const { route, file } of routes) {
    io?.signal?.throwIfAborted();
    const result = await runtime.renderRoute(route);
    rendered();
    if (result.status !== 200) {
      warnings.push(`${file} was not exported: ${result.notes.map((n) => n.note).join("; ")}`);
      continue;
    }
    for (const note of result.notes) warnings.push(`${note.file}: ${note.note}`);
    pages.push({
      route,
      file,
      rel: route === "/" ? "index.html" : `${route.slice(1)}/index.html`,
      html: result.html,
      datasources: result.datasources ?? [],
    });
  }
  const fragments: (RenderedFile & { name: string; params: boolean })[] = [];
  for (const file of fragmentFiles) {
    const name = /^fragments\/([\w-]+)\.liquid$/.exec(file)![1]!;
    io?.signal?.throwIfAborted();
    const result = await runtime.renderFragment(name, { params: {} });
    rendered();
    if (result.status !== 200) {
      warnings.push(`${file} was not exported: ${result.notes.map((n) => n.note).join("; ")}`);
      continue;
    }
    fragments.push({
      name,
      file,
      rel: `fragments/${name}/index.html`,
      html: result.html,
      datasources: result.datasources ?? [],
      params: /\bparams\b/.test(source.read(file) ?? ""),
    });
  }
  return { runtime, pages, fragments, warnings };
}

/** The datasource a form's opening tag sends to, by its hx-post or its action (/_data/<name>). */
export function dataFormName(tag: string): string | undefined {
  for (const to of [attributeOf(tag, "hx-post"), attributeOf(tag, "action")]) {
    const name = /^\/_data\/([\w-]+)/i.exec(to ?? "")?.[1];
    if (name) return name;
  }
  return undefined;
}

/** The datasources the forms of some HTML send to (/_data/<name>). */
export function formsIn(html: string): string[] {
  const names = new Set<string>();
  for (const tag of html.match(openingTags("form")) ?? []) {
    const name = dataFormName(tag);
    if (name) names.add(name);
  }
  return [...names];
}

/** What a project's pages do with what visitors send: the collected datasources they show, and those they have a form for. */
export async function collectedUse(project: BuildProject): Promise<{ shown: string[]; forms: string[] }> {
  const { runtime, pages, fragments } = await renderSite(project.source);
  const collected = (name: string) => !!runtime.data.definition(name).definition?.collected;
  const all = [...pages, ...fragments];
  const shown = new Set(all.flatMap((p) => p.datasources).filter(collected));
  const forms = new Set(all.flatMap((p) => formsIn(p.html)).filter(collected));
  return { shown: [...shown].sort(), forms: [...forms].sort() };
}

/**
 * What a website needs (ADR 0018), worked out once from its files: what its
 * pages do with what visitors send, and what its server modules do, as the
 * server given says (without one, no module is known to answer anything).
 */
export async function analyse(project: BuildProject, host?: ServerHost): Promise<SiteNeeds> {
  const { shown, forms } = await collectedUse(project);
  const { modules } = serverOf(project);
  const serverAnswers: SiteNeeds["serverAnswers"] = [];
  const writesFiles: string[] = [];
  const tasks: SiteNeeds["tasks"] = [];
  for (const [name, file] of Object.entries(modules)) {
    const kinds = (await host?.kinds(name).catch(() => undefined)) ?? [];
    const code = project.readFile(file).toString("utf8");
    const answers = kinds.filter((k): k is "action" | "route" => k === "action" || k === "route");
    if (answers.length) serverAnswers.push({ name, file, kinds: answers });
    if (/\{[^}]*\bfiles\b[^}]*\}|\.files\b/.test(code)) writesFiles.push(file);
    // Without the preview's server, a module that declares a schedule is taken at its word.
    if (kinds.includes("task") || (!host && declaresSchedule(code))) tasks.push({ name, file });
  }
  return { showsCollected: shown, forms, serverAnswers, writesFiles, tasks };
}

/** What a builder cannot do, worded for the maker. */
export function reasonLine(reason: Reason): string {
  switch (reason.kind) {
    case "shows-collected":
      return `A static site cannot show what visitors send (${reason.datasources.join(", ")}): publish it on a server or on Cloudflare instead.`;
    case "server-answers":
      return `${reason.file} answers ${reason.kinds.map((k) => (k === "action" ? "forms" : "other services' calls")).join(" and ")} at /_server/${reason.name}, which a static site cannot: publish it on a server or on Cloudflare for that.`;
    case "writes-files":
      return `${reason.file} may write files, and a Cloudflare Worker has no folder for them: publish it on a server for that.`;
    case "tasks":
      return `${reason.file} does something on its own at set times (a scheduled task), which a static site cannot: publish it on a server or on Cloudflare instead.`;
  }
}

/** The WebP copies of the images the pages show, written beside them; their widths by image. */
export async function writeImageCopies(
  html: string,
  project: BuildProject,
  images: ImageCopies | undefined,
  out: Output,
  warnings: string[],
  io?: BuildIO,
): Promise<Map<string, number[]>> {
  const copies = new Map<string, number[]>();
  if (!images) return copies;
  const files = new Set(project.files);
  const shown = imagesIn(html).filter((path) => files.has(path));
  io?.onProgress?.("images", 0, shown.length);
  for (const [i, path] of shown.entries()) {
    io?.signal?.throwIfAborted();
    try {
      const made = await images(path, project.readFile(path), IMAGE_WIDTHS);
      if (!made?.length) continue;
      for (const copy of made) out.write(copyAddress(path, copy.width), copy.data);
      copies.set(
        path,
        made.map((c) => c.width).sort((a, b) => a - b),
      );
    } catch (error) {
      warnings.push(`${path}: no smaller copies were made (${error instanceof Error ? error.message : error}).`);
    }
    io?.onProgress?.("images", i + 1, shown.length);
  }
  return copies;
}

/** The website's icon (Q746): its own favicon.ico or favicon.svg at its root, or Spaka's. */
export function siteIcon(project: BuildProject) {
  return iconAddress((path) => project.source.read(path) !== undefined);
}

type BundledScripts = { files: { path: string; code: string }[] };
const scriptsMade = new WeakMap<BuildProject, Promise<BundledScripts | undefined>>();
/**
 * The site's scripts bundled with what they import (Q745), made once per
 * export; undefined when the app gives no bundler, the site has no scripts,
 * or the bundle failed (said in the warnings, the scripts then exported as
 * they are).
 */
export function siteScripts(
  project: BuildProject,
  options: Pick<BuildOptions, "bundleScripts">,
  warnings: string[],
): Promise<BundledScripts | undefined> {
  let made = scriptsMade.get(project);
  if (!made) {
    const { assets } = siteAssets(project.source);
    made =
      options.bundleScripts && assets.modules.length
        ? options.bundleScripts(assets.modules).then(
            (bundle) => {
              if ("files" in bundle) return bundle;
              warnings.push(
                `The website's scripts could not be bundled (${bundle.error}): they are exported as they are, with their packages whole.`,
              );
              return undefined;
            },
            (error) => {
              warnings.push(`The website's scripts could not be bundled (${error}): they are exported as they are.`);
              return undefined;
            },
          )
        : Promise.resolve(undefined);
    scriptsMade.set(project, made);
  }
  return made;
}

/** The site's assets as its pages load them: with its scripts bundled, no packages and no import map (Q745). */
export async function publishedAssets(
  project: BuildProject,
  options: Pick<BuildOptions, "bundleScripts">,
  warnings: string[],
) {
  const { assets } = siteAssets(project.source);
  return (await siteScripts(project, options, warnings)) ? { ...assets, packages: [] } : assets;
}

const fontsMade = new WeakMap<BuildProject, ReturnType<typeof fontFallbacks>>();
/** Its fonts' fallbacks (Q741): their rules for site.css, and what the head needs. Made once per export. */
export function siteFonts(project: BuildProject) {
  let made = fontsMade.get(project);
  if (!made) {
    const { assets } = siteAssets(project.source);
    const styles = assets.styles.map((p) => project.source.read(p) ?? "").join("\n");
    made = fontFallbacks(styles, project.source.read("theme.css"), (path) => {
      try {
        return project.readFile(path);
      } catch {
        return undefined;
      }
    });
    fontsMade.set(project, made);
  }
  return made;
}

/**
 * The files of the project that are not templates, copied as they are: not
 * the datasources, which are in the pages (Q147), nor what is kept beside a
 * media file (its alt text and credits, which are in the pages too).
 */
export function isStatic(path: string, files: Set<string>) {
  // blocks/: a template's blocks, which the Blocks tab offers (Q235), not files of the site. A
  // stylesheet of styles/ is compiled into site.css; the pictures beside it are served as they are.
  // server/: the site's server modules and their migrations (ADR 0014), never served.
  if (/^(pages|parts|fragments|data|blocks|server)\//.test(path) || path === "theme.css" || path.endsWith(".liquid"))
    return false;
  if (/^styles\/.+\.css$/i.test(path)) return false;
  // What pnpm reads and installs, never served as it is (ADR 0013).
  if (path === "package.json" || path === "pnpm-lock.yaml" || path.split("/").includes("node_modules")) return false;
  if (
    /^media\/.+\.json$/i.test(path) &&
    [...files].some((f) => f !== path && f.startsWith("media/") && infoFile(f) === path)
  )
    return false;
  return true;
}

/**
 * What every site serves as it is: the stylesheet compiled from the classes
 * the given HTML and templates use, htmx, the theme, the modules of the
 * packages its scripts import, and the project's own files (images, icons…).
 */
export async function writeAssets(
  project: BuildProject,
  out: Output,
  texts: string[],
  options: Pick<BuildOptions, "packageModules" | "bundleScripts">,
  warnings: string[],
  io?: BuildIO,
) {
  const { assets } = siteAssets(project.source);
  const bundled = await siteScripts(project, options, warnings);
  // Bundled, the scripts hold what they use of their packages: no package's module is served whole.
  const packages = bundled ? [] : (assets.packages ?? []);
  if (packages.length) {
    io?.onProgress?.("modules", 0, 1);
    const made = options.packageModules ? await options.packageModules(packages) : new Map();
    io?.onProgress?.("modules", 1, 1);
    for (const entry of packages) {
      const result = made.get(entry.specifier);
      if (result && "code" in result) out.write(entry.url.slice(1), result.code);
      else
        warnings.push(
          `The package ${entry.specifier} ${entry.version} has no module in the export${result ? ` (${result.error})` : ""}: the pages whose scripts import it will not run them.`,
        );
    }
  }
  const styles = assets.styles.map((p) => project.source.read(p) ?? "").join("\n");
  const kit = kitOf(project.source);
  // The runtime's own alerts answer forms in every site: their classes are compiled too.
  const stylesheet = await siteStylesheet(candidates([...texts, ALERT_CLASSES].join("\n")), styles, kit);
  const fonts = await siteFonts(project);
  out.write(
    `${ASSETS}/site.css`,
    await minifyCss(`${withFallbackFamilies(stylesheet, fonts.fonts.fallbacks)}\n${fonts.css}`),
  );
  out.write(`${ASSETS}/htmx.js`, readFileSync(resolveFrom.resolve("htmx.org/dist/htmx.min.js")));
  // A website without an icon of its own gets Spaka's (Q746).
  if (siteIcon(project).spaka) out.write("favicon.svg", SPAKA_ICON);
  if (kit === "basecoat")
    out.write(`${ASSETS}/${BASECOAT_JS}`, readFileSync(resolveFrom.resolve("basecoat-css/all.min")));
  if (assets.modules.length) out.write(`${ASSETS}/${START_SCRIPT}`, START_JS);
  const theme = project.source.read("theme.css");
  if (theme !== undefined) out.write("theme.css", themeStyle(theme));
  const files = new Set(project.files);
  for (const file of bundled?.files ?? []) out.write(file.path, file.code);
  // Bundled, the scripts' own files are in the bundle: not copied besides.
  const copied = project.files.filter(
    (path) => isStatic(path, files) && !(bundled && /^scripts\/.+\.m?js$/i.test(path)),
  );
  io?.onProgress?.("files", 0, copied.length);
  for (const [i, path] of copied.entries()) {
    io?.signal?.throwIfAborted();
    out.write(path, project.readFile(path));
    io?.onProgress?.("files", i + 1, copied.length);
  }
}

/** The project's text files a published site's runtime reads (site.json). */
export function siteFiles(project: BuildProject): Record<string, string> {
  const files: Record<string, string> = {};
  for (const path of project.files) {
    const read =
      /^(pages|parts|fragments)\/.+\.liquid$/.test(path) ||
      /^data\/.+\.(md|ya?ml|json)$/i.test(path) ||
      path === "theme.css" ||
      /^media\/.+\.json$/i.test(path);
    if (!read) continue;
    const text = project.source.read(path);
    if (text !== undefined) files[path] = text;
  }
  return files;
}

/** The templates' own text, for the classes of what is shown only once published (what visitors send). */
export function templateTexts(project: BuildProject): string[] {
  return ["pages", "parts", "fragments"].flatMap((dir) =>
    project.source.list(dir).map((f) => project.source.read(f) ?? ""),
  );
}

/** A website's server modules (`server/<name>.ts` by name) and its migrations, in the order of their names (ADR 0014). */
export function serverOf(project: BuildProject): {
  modules: Record<string, string>;
  migrations: { name: string; sql: string }[];
} {
  const top = project.files.filter((f) => /^server\/[^/]+$/.test(f)).map((f) => f.slice("server/".length));
  const modules = Object.fromEntries(Object.entries(modulesAmong(top)).map(([name, file]) => [name, `server/${file}`]));
  const migrations = project.files
    .filter((f) => /^server\/migrations\/[^/]+\.sql$/.test(f))
    .sort()
    .map((f) => ({ name: f.slice("server/migrations/".length), sql: project.readFile(f).toString("utf8") }));
  return { modules, migrations };
}

/**
 * The server modules bundled beside the export's server (modules.mjs and its
 * chunks), and what site.json says of them: undefined for a site with none.
 * A Worker always imports modules.mjs, so it gets one, empty if need be.
 */
export async function writeServerModules(
  project: BuildProject,
  options: BuildOptions,
  out: Output,
  target: ServerTarget,
  warnings: string[],
  io?: BuildIO,
): Promise<PublishedServer | undefined> {
  const { modules, migrations } = serverOf(project);
  const names = Object.keys(modules);
  const tasks = await tasksOf(project, modules, options);
  if (!names.length) {
    if (target === "worker") out.write("modules.mjs", "export const modules = {};\n");
    if (!migrations.length) return undefined;
  } else {
    if (!options.server?.bundle) throw new Error("This export needs Spaka's Rolldown for the server modules.");
    io?.signal?.throwIfAborted();
    io?.onProgress?.("modules", 0, 1);
    const bundle = await options.server.bundle(modules, target);
    io?.onProgress?.("modules", 1, 1);
    if ("error" in bundle) throw new Error(`The server modules could not be bundled: ${bundle.error}`);
    for (const file of bundle.files) out.write(file.path, file.code);
    for (const warning of bundle.warnings) warnings.push(`Server modules: ${warning}`);
  }
  const trigger = triggerOf(tasks);
  return {
    modules: names,
    secrets: Object.keys(options.server?.secrets ?? {}).sort(),
    migrations,
    ...(tasks.length ? { tasks, ...(trigger ? { trigger } : {}) } : {}),
  };
}

/**
 * The website's scheduled tasks (Q637), as the preview's server reads them:
 * each module's schedule (Q653), in its own zone or the website's (Q654).
 * A module that declares one cannot be exported without that server.
 */
async function tasksOf(
  project: BuildProject,
  modules: Record<string, string>,
  options: BuildOptions,
): Promise<PublishedTask[]> {
  const host = options.server?.host;
  const zone = options.timezone ?? systemTimezone();
  const tasks: PublishedTask[] = [];
  for (const [name, file] of Object.entries(modules)) {
    if (!declaresSchedule(project.readFile(file).toString("utf8"))) continue;
    if (!host)
      throw new Error(
        `${file} has a scheduled task, which only the preview's server reads: open the website in Spaka and export it again.`,
      );
    if (!(await host.kinds(name))?.includes("task")) continue;
    const { schedule, timezone } = await host.schedule(name);
    tasks.push({ name, schedule, timezone: timezone ?? zone });
  }
  return tasks;
}

/**
 * The website's secrets as .env lines (Q516): those Spaka keeps, which replace
 * an earlier export's, then those the modules read with no value, left for the
 * maker to give.
 */
export function secretLines(secrets: Record<string, string> = {}) {
  const names = Object.keys(secrets).sort();
  const given = names.filter((n) => secrets[n]);
  const missing = names.filter((n) => !secrets[n]);
  return {
    given: given.map((name) => ({ name, value: secrets[name]! })),
    missing: missing.length
      ? [
          {
            name: missing[0]!,
            lines: `${MISSING_HEADER}\n${missing.map((n) => `# ${n}=`).join("\n")}`,
          },
        ]
      : [],
  };
}

const MISSING_HEADER = "# Secrets the server modules read, not given in Spaka: give them here.";
const SECRETS_HEADER = "# The website's secrets, kept by Spaka and read by its server modules. Keep them private.";

const ENV_HEADER = "# The website's management token, with which Spaka reads what visitors send. Keep it private.";

/**
 * The export's .env: the website's management token (Q191), read by the
 * server or sent by wrangler at deploy, then what the maker wrote into the
 * .env of the export this one replaces (Q556), and each of the variables
 * given that it does not set yet, with the lines that explain it.
 */
export function writeEnv(
  out: Output,
  token: string | undefined,
  earlier?: string,
  variables: { name: string; lines: string }[] = [],
  secrets: Record<string, string> = {},
) {
  const { given, missing } = secretLines(secrets);
  const replaced = new Set(["SPAKA_TOKEN", ...given.map((s) => s.name)]);
  const kept = (earlier ?? "")
    .split(/\r?\n/)
    .filter((line) => line !== ENV_HEADER && line !== SECRETS_HEADER && line !== MISSING_HEADER)
    .filter((line) => !/^#\s*[A-Z][A-Z0-9_]*=$/.test(line))
    .filter((line) => !replaced.has(/^\s*([A-Za-z_][\w]*)\s*=/.exec(line)?.[1] ?? ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const parts = [
    ...(token ? [`${ENV_HEADER}\nSPAKA_TOKEN=${token}`] : []),
    ...(given.length ? [`${SECRETS_HEADER}\n${given.map((s) => `${s.name}=${envValue(s.value)}`).join("\n")}`] : []),
    ...(kept ? [kept] : []),
    ...variables.filter((v) => !new RegExp(`^\\s*${v.name}\\s*=`, "m").test(kept)).map((v) => v.lines),
    ...missing.map((v) => v.lines),
  ];
  if (parts.length) out.write(".env", `${parts.join("\n\n")}\n`);
}

/** A value as a .env line holds it: quoted, literally, when it has spaces, quotes or a #. */
export function envValue(value: string): string {
  if (!/[\s"'#\\]/.test(value)) return value;
  return value.includes("'") ? `"${value}"` : `'${value}'`;
}

/** A name for what an export creates: lower case, letters, digits and dashes. */
export function slug(name: string, fallback = "website"): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");
  return /^[a-z]/.test(s) ? s : s ? `site-${s}` : fallback;
}

/** Every token of the HTML that could be a Tailwind class; Tailwind ignores the others. */
export function candidates(html: string): string[] {
  return [...new Set(html.split(/[\s"'`<>=]+/).filter((t) => t && t.length < 200))];
}

/**
 * The site's stylesheet: the layers' order first, so that the kit's components
 * come before the site's own (LAYER_ORDER, as in the preview), the bridge to
 * the theme, then Tailwind's and the kit's compiled for these classes:
 * daisyUI's for a website, Basecoat's for an app (ADR 0022).
 */
export async function siteStylesheet(classes: string[], styles = "", kit: Kit = "daisyui"): Promise<string> {
  const compiled =
    kit === "basecoat"
      ? await basecoatTailwind(classes, styles)
      : daisyuiBelowComponents(await tailwind(classes, styles));
  return `${LAYER_ORDER}\n${bridgeCss(kit)}\n${compiled}`;
}

let base: string | undefined;
/** The stylesheet for these classes, the site's own styles/*.css compiled with them (ADR 0011). */
async function tailwind(classes: string[], styles = ""): Promise<string> {
  base ??= readFileSync(resolveFrom.resolve("tailwindcss/index.css"), "utf8");
  const compiler = await compile(`${base}\n@plugin "daisyui";\n${TAILWIND_THEME}\n${styles}`, {
    loadModule: async (id, from) => {
      if (id !== "daisyui") throw new Error(`Unexpected plugin: ${id}`);
      return { module: (await import("daisyui")).default, base: from, path: id };
    },
  });
  return compiler.build(classes);
}

/** A server whose loads give nothing, for rendering a site whose own server runs them. */
const NO_LOADS: ServerHost = {
  kinds: async () => ["load"],
  load: async () => undefined,
  action: async () => ({ value: undefined }),
  route: async () => new Response(null, { status: 404 }),
  limit: async () => DEFAULT_ACTION_LIMIT,
  task: async () => undefined,
  schedule: async () => ({ schedule: "0 9 * * *" }),
};

/**
 * What the Node and Cloudflare exports share: public/ with the files served
 * as they are (the stylesheet compiled from the templates too, for what is
 * shown only once visitors send it), site.json for the runtime, and the
 * server the app ships.
 */
export async function writePublishedSite(
  project: BuildProject,
  options: BuildOptions,
  out: Output,
  server: string,
  io?: BuildIO,
) {
  if (!options.serverBundle) throw new Error(`This export needs the app's ${server}, which was not given.`);
  // Rendered here only for the images the pages show: the server's loads run once it is published.
  const { pages, fragments, warnings } = await renderSite(project.source, NO_LOADS, io);
  const html = [...pages, ...fragments].map((p) => p.html).join("\n");
  const pub = out.under("public");
  const copies = await writeImageCopies(html, project, options.images, pub, warnings, io);
  await writeAssets(project, pub, [html, ...templateTexts(project)], options, warnings, io);
  const modules = await writeServerModules(
    project,
    options,
    out,
    server === "worker.mjs" ? "worker" : "node",
    warnings,
    io,
  );
  out.write(
    "site.json",
    JSON.stringify({
      files: siteFiles(project),
      images: Object.fromEntries(copies),
      assets: await publishedAssets(project, options, warnings),
      ...(kitOf(project.source) === "basecoat" ? { kit: "basecoat" } : {}),
      ...(modules ? { server: modules } : {}),
      icon: siteIcon(project).href,
      fonts: (await siteFonts(project)).fonts,
    }),
  );
  out.write(server, options.serverBundle);
  const base = options.basePath === undefined ? "/" : normalBasePath(options.basePath);
  if (base && base !== "/")
    warnings.push(
      `A website with a server is served from the root of its address: its base path (${base}) is for a static site only.`,
    );
  return {
    pages: pages.map((p) => p.route),
    fragments: fragments.map((f) => `/fragments/${f.name}`),
    warnings,
    /** What site.json says of the server modules, their tasks' trigger among it. */
    server: modules,
  };
}
