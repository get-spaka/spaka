// A published site (Q175, Q176, Q186): the project's templates, datasources
// and theme in one site.json the export writes beside the server, read by the
// same runtime as the preview's, without its repairs and marks. Portable: the
// Node server and the Cloudflare Worker both build their runtime here.
import type { CollectedStore } from "../collected.ts";
import type { SiteFonts } from "../fonts.ts";
import { exportHead } from "../head.ts";
import { Runtime } from "../runtime.ts";
import type { SiteAssets } from "../scripts.ts";
import type { PublishedServer, ServerHost } from "../server.ts";
import type { Kit } from "../site-package.ts";
import { memorySource } from "../source.ts";

/** What an export writes into site.json. */
export type PublishedSite = {
  /** The project's text files the runtime reads: pages, parts, fragments, data, theme.css, what is kept beside media. */
  files: Record<string, string>;
  /** The widths of the WebP copies made of each image (Q156). */
  images: Record<string, number[]>;
  /** The site's scripts the head loads (ADR 0011). */
  assets?: SiteAssets;
  /** Its kit, when it is an app's (ADR 0022): its pages then load Basecoat's script. */
  kit?: Kit;
  /** Its server modules (ADR 0014), bundled beside the server into modules.mjs. */
  server?: PublishedServer;
  /** Its icon's address (Q746): its own, or Spaka's that the export wrote. */
  icon?: string;
  /** Its fonts' fallbacks and the files its first screen needs (Q741). */
  fonts?: SiteFonts;
};

/** What modules.mjs exports: each module, imported when first asked for. */
export type BundledModules = { modules: Record<string, () => Promise<unknown>> };

export function siteRuntime(
  site: PublishedSite,
  collected: CollectedStore,
  managementToken?: string,
  server?: ServerHost,
): Runtime {
  const theme = site.files["theme.css"];
  return new Runtime(memorySource(site.files), {
    repair: false,
    trace: false,
    // A published site's files have no package.json: its kit is the export's (Q777).
    ...(site.kit ? { kit: site.kit } : {}),
    head: (page) =>
      exportHead(theme, site.assets, site.kit, {
        page,
        ...(site.icon ? { icon: site.icon } : {}),
        ...(site.fonts ? { fonts: site.fonts } : {}),
      }),
    images: site.images,
    collected,
    ...(managementToken ? { managementToken } : {}),
    ...(server
      ? {
          server,
          // A module's error is logged where the host keeps its logs.
          onServerError: ({ module, kind, message }) => console.error(`server/${module} (${kind}): ${message}`),
        }
      : {}),
  });
}
