// Publishing a project (Q181, Q186; ADR 0018): what the website needs is worked
// out once, the builder chosen makes its bundle in a working folder of the
// app's, and a hosting service puts it at its place. The app knows only the
// builders' and the services' common interfaces.
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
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
import type { ExportResult, PublishInfo } from "../../shared/ipc";
import { published } from "../history/history";
import { webpCopies } from "../media/library";
import type { DeployIO, Deployment, HostingService, Place } from "./services/service";

export type PublishOptions = {
  builder: string;
  service: HostingService;
  place: Place;
  /** The app's working folder for this website's bundle, emptied before each build and removed after. */
  buildDir: string;
  /** The website's name, for the names an export gives. */
  name: string;
  /** Where the app keeps the servers it ships (server.mjs, worker.mjs). */
  hostsDir: string;
  formServices?: Record<string, string>;
  /** Where the website starts in its address (Q586): the root when absent. */
  basePath?: string;
  /** The website's management token, made when a builder first needs it (Q191). */
  managementToken: () => string;
  /** The modules of the packages the site's scripts import, made by Spaka's Rolldown (ADR 0013). */
  packageModules?: BuildOptions["packageModules"];
  /** The site's scripts bundled with what they import, by Spaka's Rolldown (Q745). */
  bundleScripts?: BuildOptions["bundleScripts"];
  /** The website's server modules: their loads, bundling and secrets (ADR 0014). */
  server?: BuildOptions["server"];
  /** How the build is followed and stopped. */
  io?: BuildIO;
  /** How putting it at its place is followed and stopped. */
  deploy?: DeployIO;
};

function buildProject(projectDir: string, name: string): BuildProject {
  return {
    name,
    source: diskSource(projectDir),
    files: listFiles(projectDir),
    readFile: (path: string) => readFileSync(join(projectDir, path)),
  };
}

/** The ways of publishing, as the Publish dialog lists them (Q181), and the forms that need a form service. */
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

export async function publishProject(
  projectDir: string,
  options: PublishOptions,
): Promise<ExportResult & { deployment: Deployment }> {
  const builder = builderById(options.builder);
  if (!builder) throw new Error(`There is no ${options.builder} export.`);
  if (!options.service.accepts.includes(builder.kind))
    throw new Error(`The ${options.service.id} hosting service does not take a ${builder.kind} bundle.`);
  const project = buildProject(projectDir, options.name);
  const needs = await analyse(project, options.server?.host);
  const refused = builder.supports(needs).refused[0];
  if (refused) throw new Error(reasonLine(refused));
  // What the maker wrote into the earlier .env is kept (Q556), and the Worker's database's id.
  const earlier = builder.needs.managementToken ? await options.service.earlier(options.place) : undefined;
  rmSync(options.buildDir, { recursive: true, force: true });
  try {
    const bundle = await builder.build(
      project,
      {
        outDir: options.buildDir,
        needs,
        images: webpCopies,
        ...(builder.server ? { serverBundle: readFileSync(join(options.hostsDir, builder.server), "utf8") } : {}),
        ...(options.formServices ? { formServices: options.formServices } : {}),
        ...(options.basePath ? { basePath: options.basePath } : {}),
        ...(builder.needs.managementToken ? { managementToken: options.managementToken() } : {}),
        ...(earlier ? { earlier } : {}),
        ...(options.packageModules ? { packageModules: options.packageModules } : {}),
        ...(options.bundleScripts ? { bundleScripts: options.bundleScripts } : {}),
        ...(options.server ? { server: options.server } : {}),
      },
      options.io,
    );
    const deployment = await options.service.deploy(bundle, options.place, options.deploy);
    return {
      folder: options.place.id,
      builder: builder.id,
      pages: bundle.pages,
      files: bundle.files.length,
      warnings: bundle.warnings,
      guide: builder.guide(bundle),
      deployment,
    };
  } finally {
    rmSync(options.buildDir, { recursive: true, force: true });
  }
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
