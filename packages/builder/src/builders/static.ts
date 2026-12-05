// A static website (decisions: static export at build step 1): each page and
// each fragment rendered once into an HTML file, served by any static file
// host. It cannot keep what visitors send: a form sends to a form service's
// address instead (Q178), and a page showing what visitors sent refuses it.
import { exportHead, injectHead, kitOf, type ProjectSource, siteAssets, TRAP_FIELD, withSrcset } from "@spaka/runtime";
import type {
  Builder,
  BuildIO,
  BuildOptions,
  BuildProject,
  ImageCopies,
  SiteBundle,
  SiteNeeds,
  Support,
} from "../builder.ts";
import {
  analyse,
  Output,
  publishedAssets,
  reasonLine,
  renderSite,
  siteFonts,
  siteIcon,
  writeAssets,
  writeImageCopies,
} from "../shared.ts";

/**
 * What a static site cannot do (Q503, Q178): show what visitors send, or run
 * a server module's scheduled tasks (Q637), which refuses it; answer forms or
 * other services' calls with a server module, whose loads still run at export.
 */
function staticSupport(needs: SiteNeeds): Support {
  return {
    refused: [
      ...(needs.showsCollected.length ? [{ kind: "shows-collected" as const, datasources: needs.showsCollected }] : []),
      // A static site has no server to run them on (Q637).
      ...needs.tasks.map((t) => ({ kind: "tasks" as const, ...t })),
    ],
    limits: needs.serverAnswers.map((a) => ({ kind: "server-answers", ...a })),
  };
}

/**
 * Points each form that sends to /_data/<name> at the form service given for
 * that datasource, as a plain form: without htmx's attributes, nor the trap
 * field the runtime adds, which a service would keep as a value.
 */
export function formsToServices(
  html: string,
  services: Record<string, string>,
  file: string,
  warnings: string[],
): string {
  if (!html.includes("/_data/")) return html;
  const trap = new RegExp(
    `<div aria-hidden="true" style="[^"]*"><input type="text" name="${TRAP_FIELD}"[^>]*></div>`,
    "g",
  );
  return html.replace(trap, "").replace(/<form\b[^>]*>/gi, (tag) => {
    const name = /\s(?:hx-post|action)\s*=\s*["']?\/_data\/([\w-]+)/i.exec(tag)?.[1];
    if (!name) return tag;
    const plain = tag.replace(/\s(?:hx-[\w:.-]+|action|method)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, "");
    const service = services[name]?.trim();
    if (!service) {
      warnings.push(`${file}: the ${name} form has no form service's address, so it sends nothing.`);
      return plain;
    }
    return plain.replace(/^<form\b/i, `<form action="${service.replaceAll('"', "&quot;")}" method="post"`);
  });
}

export async function buildStatic(options: {
  source: ProjectSource;
  outDir: string;
  files?: string[];
  readFile?: (path: string) => Buffer;
  images?: ImageCopies;
  formServices?: Record<string, string>;
  packageModules?: BuildOptions["packageModules"];
  bundleScripts?: BuildOptions["bundleScripts"];
  server?: BuildOptions["server"];
  needs?: SiteNeeds;
  io?: BuildIO;
  basePath?: string;
}): Promise<SiteBundle> {
  const project: BuildProject = {
    name: "",
    source: options.source,
    files: options.files ?? [],
    readFile: options.readFile ?? (() => Buffer.alloc(0)),
  };
  const out = new Output(options.outDir, "", [], {}, options.basePath);
  const io = options.io;
  const needs = options.needs ?? (await analyse(project, options.server?.host));
  const { pages, fragments, warnings } = await renderSite(project.source, options.server?.host, io);
  warnings.push(...staticSupport(needs).limits.map(reasonLine));
  for (const f of fragments)
    if (f.params) warnings.push(`${f.file} reads its parameters: a static site serves it once, without them.`);
  const all = [...pages, ...fragments];
  const html = all.map((p) => p.html).join("\n");
  const copies = await writeImageCopies(html, project, options.readFile && options.images, out, warnings, io);
  const theme = project.source.read("theme.css");
  const assets = await publishedAssets(project, options, warnings);
  const kit = kitOf(project.source);
  const icon = siteIcon(project).href;
  const { fonts } = await siteFonts(project);
  for (const page of pages) {
    // The head is chosen on the page as it is served, its forms sent to their services: htmx only if it still needs it.
    const html = formsToServices(withSrcset(page.html, copies), options.formServices ?? {}, page.file, warnings);
    out.write(page.rel, injectHead(html, exportHead(theme, assets, kit, { page: html, icon, fonts })));
  }
  for (const f of fragments)
    out.write(f.rel, formsToServices(withSrcset(f.html, copies), options.formServices ?? {}, f.file, warnings));
  await writeAssets(project, out, [html], options, warnings, io);
  return {
    kind: "static",
    dir: options.outDir,
    files: out.files,
    manifest: out.manifest,
    pages: pages.map((p) => p.route),
    fragments: fragments.map((f) => `/fragments/${f.name}`),
    warnings,
  };
}

export const staticBuilder: Builder = {
  id: "static",
  kind: "static",
  needs: { managementToken: false, formServices: true },
  supports: staticSupport,
  async build(project: BuildProject, options: BuildOptions, io?: BuildIO) {
    const needs = options.needs ?? (await analyse(project, options.server?.host));
    const refused = staticSupport(needs).refused[0];
    if (refused) throw new Error(reasonLine(refused));
    return buildStatic({ ...project, ...options, needs, ...(io ? { io } : {}) });
  },
  // Put online at a hosting service by dragging the folder onto its page (Q553).
  guide: () => [{ id: "open" }, { id: "drop" }, { id: "keep" }, { id: "update" }, { id: "forms" }],
};
