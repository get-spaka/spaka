import { rename, rmdir } from "node:fs/promises";
import starlight from "@astrojs/starlight";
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
  integrations: [
    // The help at /docs/ (Q601, the plan's slice 6): its languages follow Astro's i18n above.
    starlight({
      title: { en: "Spaka Help", fr: "Aide de Spaka" },
      logo: { src: "./src/assets/spaka.svg" },
      favicon: "/favicon.svg",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/get-spaka/spaka" }],
      customCss: ["@fontsource-variable/inter", "@fontsource-variable/geist-mono", "./src/styles/help.css"],
      // The help in the site's look (Q615): the site's header, dark until the light theme is picked.
      components: {
        Header: "./src/components/starlight/Header.astro",
        MobileMenuFooter: "./src/components/starlight/MobileMenuFooter.astro",
        MobileMenuToggle: "./src/components/starlight/MobileMenuToggle.astro",
        PageTitle: "./src/components/starlight/PageTitle.astro",
        Sidebar: "./src/components/starlight/Sidebar.astro",
        ThemeProvider: "./src/components/starlight/ThemeProvider.astro",
      },
      sidebar: [{ label: "Guides", translations: { fr: "Guides" }, items: [{ autogenerate: { directory: "docs" } }] }],
      disable404Route: true,
      routeMiddleware: "./src/help-route.ts",
    }),
    frenchNotFound,
  ],
  // The templates' covers, from their catalogue, sized when the site is built (src/lib/covers.ts).
  image: { domains: ["templates.spaka.app"] },
  vite: {
    plugins: [tailwindcss()],
    // The templates' pictures come from their submodule, beside the site (src/lib/pictures.ts).
    server: { fs: { allow: ["../.."] } },
  },
});
