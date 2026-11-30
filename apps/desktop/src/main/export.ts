// Exporting a project into a folder the maker picks, with one of the
// builders (Q181, Q186): the app knows only their common interface.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import {
  analyse,
  BUILDERS,
  type BuildIO,
  type BuildOptions,
  type BuildProject,
  builderById,
  reasonLine,
} from "@spaka/builder";
import { diskSource } from "@spaka/runtime/node";
import type { ExportResult, PublishInfo } from "../shared/ipc";
import { published } from "./history/history";
import { webpCopies } from "./media/library";
import { slug } from "./projects";

/** Marks a folder as an export of Spaka's, which a new export may replace. */
const MARKER = ".spaka-export";

/**
 * The folder the export goes into: the chosen one when it is empty or holds a
 * previous export, else a new folder inside it, so that nothing of the
 * maker's is ever overwritten, named after the website (its folder is
 * project-<random id>, Q410).
 */
export function exportFolder(chosen: string, projectDir: string, name: string): string {
  const usable = (dir: string) =>
    !existsSync(dir) || existsSync(join(dir, MARKER)) || readdirSync(dir).filter((f) => f !== ".DS_Store").length === 0;
  if (usable(chosen)) return chosen;
  const base = `${slug(name) || basename(projectDir)}-site`;
  let folder = join(chosen, base);
  for (let n = 2; !usable(folder); n++) folder = join(chosen, `${base}-${n}`);
  return folder;
}

/**
 * What a new export keeps of the one it replaces: what a server keeps (its
 * SQLite records, run on this machine), what installing and deploying made,
 * and the Worker's configuration, which holds the database's id.
 */
const KEPT = new Set(["data", "node_modules", ".wrangler", ".git", "wrangler.jsonc"]);

export type ExportOptions = {
  builder: string;
  /** The website's name, for the names an export gives. */
  name: string;
  /** Where the app keeps the servers it ships (server.mjs, worker.mjs). */
  hostsDir: string;
  formServices?: Record<string, string>;
  /** The website's management token, made when a builder first needs it (Q191). */
  managementToken: () => string;
  /** The modules of the packages the site's scripts import, made by Spaka's Rolldown (ADR 0013). */
  packageModules?: BuildOptions["packageModules"];
  /** The website's server modules: their loads, bundling and secrets (ADR 0014). */
  server?: BuildOptions["server"];
  /** How the build is followed and stopped. */
  io?: BuildIO;
};

function buildProject(projectDir: string, name: string): BuildProject {
  return {
    name,
    source: diskSource(projectDir),
    files: listFiles(projectDir),
    readFile: (path: string) => readFileSync(join(projectDir, path)),
  };
}

/** The ways of exporting, as the Publish dialog lists them (Q181), and the forms that need a form service. */
export async function publishChoices(projectDir: string, name: string): Promise<PublishInfo> {
  const needs = await analyse(buildProject(projectDir, name));
  return {
    choices: BUILDERS.map((b) => {
      const refused = b.supports(needs).refused.flatMap((r) => (r.kind === "shows-collected" ? r.datasources : []));
      return { id: b.id, needs: { ...b.needs }, ...(refused.length ? { refused } : {}) };
    }),
    forms: needs.forms,
  };
}

export async function exportProject(projectDir: string, chosen: string, options: ExportOptions): Promise<ExportResult> {
  const builder = builderById(options.builder);
  if (!builder) throw new Error(`There is no ${options.builder} export.`);
  const project = buildProject(projectDir, options.name);
  const needs = await analyse(project, options.server?.host);
  const refused = builder.supports(needs).refused[0];
  if (refused) throw new Error(reasonLine(refused));
  const folder = exportFolder(chosen, projectDir, options.name);
  // A previous export is replaced: no page that no longer exists is left behind.
  // What the maker wrote into its .env is given to the builder, which keeps it (Q556),
  // and the Worker's configuration, which holds its database's id.
  const earlier: { env?: string; wranglerConfig?: string } = {};
  if (existsSync(join(folder, MARKER))) {
    const read = (file: string) => {
      try {
        return readFileSync(join(folder, file), "utf8");
      } catch {
        return undefined;
      }
    };
    const env = read(".env");
    const wranglerConfig = read("wrangler.jsonc");
    if (env !== undefined) earlier.env = env;
    if (wranglerConfig !== undefined) earlier.wranglerConfig = wranglerConfig;
    for (const entry of readdirSync(folder))
      if (!KEPT.has(entry)) rmSync(join(folder, entry), { recursive: true, force: true });
  }
  mkdirSync(folder, { recursive: true });
  const result = await builder.build(
    project,
    {
      outDir: folder,
      needs,
      images: webpCopies,
      ...(builder.server ? { serverBundle: readFileSync(join(options.hostsDir, builder.server), "utf8") } : {}),
      ...(options.formServices ? { formServices: options.formServices } : {}),
      ...(builder.needs.managementToken ? { managementToken: options.managementToken() } : {}),
      ...(builder.needs.managementToken ? { earlier } : {}),
      ...(options.packageModules ? { packageModules: options.packageModules } : {}),
      ...(options.server ? { server: options.server } : {}),
    },
    options.io,
  );
  writeFileSync(join(folder, MARKER), "This folder was exported by Spaka. A new export replaces what it holds.\n");
  return {
    folder,
    builder: builder.id,
    pages: result.pages,
    files: result.files.length,
    warnings: result.warnings,
    guide: builder.guide(result),
  };
}

function listFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      const rel = relative(root, abs).split("\\").join("/");
      if (!published(rel)) continue;
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile()) out.push(rel);
    }
  };
  walk(root);
  return out;
}
