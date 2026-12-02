import { rename, rmdir } from "node:fs/promises";
import tailwindcss from "@tailwindcss/vite";
import type { AstroIntegration } from "astro";
import { defineConfig } from "astro/config";

/**
 * For an address it doesn't have, the Worker serves the nearest 404.html
 * (wrangler.jsonc): the French one goes at fr/404.html, where Astro would
 * leave it at fr/404/index.html.
 */
const frenchNotFound: AstroIntegration = {
  name: "spaka:french-not-found",
  hooks: {
    "astro:build:done": async ({ dir }) => {
      await rename(new URL("fr/404/index.html", dir), new URL("fr/404.html", dir));
      await rmdir(new URL("fr/404/", dir));
    },
  },
};

// Spaka's public site (Q593-Q605): pages built ahead of time, served as static
// files by its own Worker (wrangler.jsonc). English at the root, French under
// /fr/, never a forced redirect between them (Q596).
export default defineConfig({
  site: "https://spaka.app",
  output: "static",
  i18n: {
    locales: ["en", "fr"],
    defaultLocale: "en",
    routing: { prefixDefaultLocale: false },
  },
  integrations: [frenchNotFound],
  vite: {
    plugins: [tailwindcss()],
    // The templates' pictures come from their submodule, beside the site (src/lib/pictures.ts).
    server: { fs: { allow: ["../.."] } },
  },
});
