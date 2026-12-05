// What every builder offers (Q181, Q186; ADR 0018): the app works out once what
// a website needs (analyse), asks each builder whether it supports it, and
// builds with the one chosen into a bundle, which a hosting service puts
// online. A new kind of output is one more file in builders/ and one more line
// in BUILDERS; a new place to publish is a hosting service of the app's.
import type { PackageImport, ProjectSource, ServerHost } from "@spaka/runtime";

/** The project being exported. */
export type BuildProject = {
  /** The website's name, for the names an export gives (a Worker, its database, an image). */
  name: string;
  source: ProjectSource;
  /** Every file of the project that is published, for the ones copied as they are (images, icons…). */
  files: string[];
  /** Reads a project file's bytes. */
  readFile: (path: string) => Buffer;
};

/**
 * Makes the WebP copies of an image at the widths given (or at its own width
 * when it is narrower), or undefined for an image kept as it is (a drawing,
 * an animation). Given by the app, which has an image library: the builder
 * itself stays portable.
 */
export type ImageCopies = (
  path: string,
  data: Buffer,
  widths: number[],
) => Promise<{ width: number; data: Buffer }[] | undefined>;

export type BuildOptions = {
  outDir: string;
  /** WebP copies of the images the pages use (Q156); without it, the images are only copied. */
  images?: ImageCopies;
  /** The server the app ships for this builder (server.mjs, worker.mjs), for those that need one. */
  serverBundle?: string;
  /** Where each collected datasource's form sends, for a static site (Q178): a form service's address. */
  formServices?: Record<string, string>;
  /**
   * The website's management token, for the builders that need one: written
   * into the export's .env (Q191), which git and the Docker image leave out.
   */
  managementToken?: string;
  /**
   * What the bundle this one replaces left where it was put, read before it is
   * replaced: the .env the maker wrote into (a domain name, Q556), kept; the
   * Worker's configuration, which holds its database's id.
   */
  earlier?: { env?: string; wranglerConfig?: string };
  /** What the website needs (analyse), when the app has worked it out already. */
  needs?: SiteNeeds;
  /** The day of the export, for the Worker's compatibility date. */
  today?: Date;
  /**
   * The modules of the packages the site's scripts import (ADR 0013), made by
   * the app's Vite: each one's code by its specifier, or why it could not be
   * made. Without it, an export that needs them says so.
   */
  packageModules?: (packages: PackageImport[]) => Promise<Map<string, { code: string } | { error: string }>>;
  /**
   * The site's scripts (its pages' entries, `scripts/<name>.js`) bundled with
   * what they import, by the app's Rolldown (Q745): the files by path, or why
   * not. Without it, or when it fails, the scripts are exported as they are,
   * with the packages' modules and the import map.
   */
  bundleScripts?: (entries: string[]) => Promise<{ files: { path: string; code: string }[] } | { error: string }>;
  /** The website's server modules (ADR 0014): without it, an export of a site that has some says so. */
  server?: ServerOptions;
  /**
   * Where the website starts in its address (Q586): "/" by default, "/<repository>/"
   * for GitHub Pages. A static site writes it in front of its addresses; a
   * website with a server is served from the root of its address.
   */
  basePath?: string;
  /**
   * The website's time zone, in which its scheduled tasks run when their
   * module names none (Q654): this computer's when not given.
   */
  timezone?: string;
};

/** Where a website's server modules are bundled for: the Node export's server, or a Cloudflare Worker. */
export type ServerTarget = "node" | "worker";

/** The server modules bundled: modules.mjs and its chunks, by path in the export; or why not. */
export type ServerBundle = { files: { path: string; code: string }[]; warnings: string[] } | { error: string };

/** What the exports need of a website's server modules (ADR 0014), given by the app. */
export type ServerOptions = {
  /** Runs their loads at export, for a static site: the preview's server process. */
  host?: ServerHost;
  /** Bundles them for a target, with the packages they import (`server/<name>.ts` by name). */
  bundle?: (modules: Record<string, string>, target: ServerTarget) => Promise<ServerBundle>;
  /** The website's secrets, by name, written into the export's .env (Q516). */
  secrets?: Record<string, string>;
};

/** The kinds of bundle: static files, a Cloudflare Worker, a Node.js server (ADR 0018). */
export type BundleKind = "static" | "worker" | "node";

/** A file of a bundle: its fingerprint, with which a new publish sends only what changed. */
export type ManifestEntry = { sha256: string; size: number; type: string };

/** What a builder makes of a project, in a folder (ADR 0018). */
export type SiteBundle = {
  kind: BundleKind;
  /** The folder it was built in. */
  dir: string;
  /** Files written, relative to dir, in the order they were written. */
  files: string[];
  /** Every file of files, by its path. */
  manifest: Record<string, ManifestEntry>;
  pages: string[];
  fragments: string[];
  /** What the site cannot do the way the preview does. */
  warnings: string[];
  /** The names the export gave, used by its guide. */
  name?: string;
};

/** The steps a build reports, each counted as it goes. */
export type BuildStep = "pages" | "images" | "modules" | "files";

/** How a build is followed and stopped. */
export type BuildIO = {
  onProgress?: (step: BuildStep, done: number, total: number) => void;
  /** Checked between pages, images and files: an aborted build throws its reason. */
  signal?: AbortSignal;
};

/** What a website needs, worked out once from its files (ADR 0018). */
export type SiteNeeds = {
  /** The collected datasources (Q171) a page or fragment shows. */
  showsCollected: string[];
  /** The collected datasources a form sends to. */
  forms: string[];
  /** The server modules that answer visitors' forms (action) or other services' calls (route) (ADR 0014). */
  serverAnswers: { name: string; file: string; kinds: ("action" | "route")[] }[];
  /** The server modules that may write files (Q524). */
  writesFiles: string[];
  /** The server modules that do something on their own at set times, a scheduled task (Q637). */
  tasks: { name: string; file: string }[];
};

/** Something of a website's that a builder cannot do. */
export type Reason =
  | { kind: "shows-collected"; datasources: string[] }
  | { kind: "server-answers"; name: string; file: string; kinds: ("action" | "route")[] }
  | { kind: "writes-files"; file: string }
  | { kind: "tasks"; name: string; file: string };

/**
 * Whether a builder can make a website: refused, it cannot; its limits are
 * what the website does in the preview that it will not do once published.
 */
export type Support = { refused: Reason[]; limits: Reason[] };

/** One step of a builder's guide, worded by the app under the builder's id and the step's. */
export type GuideStep = { id: string; command?: string };

export interface Builder {
  /** "static", "node", "cloudflare"… : the way of publishing, as the app names it. */
  readonly id: string;
  readonly kind: BundleKind;
  /** The server the app ships that this builder copies (BuildOptions.serverBundle): "server.mjs", "worker.mjs". */
  readonly server?: string;
  readonly needs: {
    /** The published site answers the app's management API, with the website's token. */
    managementToken: boolean;
    /** Forms send to a form service's address, given per datasource. */
    formServices: boolean;
  };
  /** What of the website's needs it cannot do, and why. */
  supports(needs: SiteNeeds): Support;
  /** Builds into options.outDir; refused, throws why. */
  build(project: BuildProject, options: BuildOptions, io?: BuildIO): Promise<SiteBundle>;
  /** The steps that put the bundle online from a folder, as data the app words. */
  guide(bundle: SiteBundle): GuideStep[];
}
