// A template's format and checks (Q240, ADR 0011): read from a folder or a
// .zip alike, copied into a project without its manifest and pictures, and
// checked rule by rule; then every template of the app's own folder, as a
// finished one.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import { checkTemplate, fixedColors } from "./check";
import { projectFiles, readTemplate, readTemplateFolder, readTemplateZip, type TemplateFiles } from "./reader";
import { readZip, writeZip } from "./zip";

const MANIFEST = {
  id: "atelier",
  version: "1.0.0",
  name: "Atelier",
  description: "A calm studio site whose sections rise into view, with a large type hero and a grid of work.",
  category: "portfolio",
  tags: ["studio", "ceramics"],
  author: { name: "Spaka", url: "https://spaka.app" },
  licence: "MIT",
  app: "0.2.0",
};

/** A lockfile as Spaka's pnpm writes it for Motion alone. */
const lockfile = (packages: Record<string, string> = { motion: "14.9.0" }) => `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true
  excludeLinksFromLockfile: false

importers:

  .:
    dependencies:
${Object.entries(packages)
  .map(([name, version]) => `      ${name}:\n        specifier: ${version}\n        version: ${version}\n`)
  .join("")}
packages:

${Object.entries(packages)
  .map(([name, version]) => `  ${name}@${version}:\n    resolution: {integrity: sha512-x}\n`)
  .join("\n")}
snapshots:

${Object.entries(packages)
  .map(([name, version]) => `  ${name}@${version}: {}\n`)
  .join("\n")}`;
const packageJson = (dependencies: Record<string, unknown> = { motion: "14.9.0" }, more: object = {}) =>
  JSON.stringify({ private: true, type: "module", dependencies, ...more });

const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><title>${title}</title></head><body>
{% render 'header' %}
<main>
${body}
</main>
</body></html>`;

/** A small, good template, every file of it. */
function good(): Record<string, string | Buffer> {
  return {
    "template.json": JSON.stringify(MANIFEST, null, 2),
    "CHANGELOG.md": "# Atelier\n\n## 1.0.0\n\n- feat: the first version.\n",
    "theme.css":
      ":root {\n  --theme-color-primary: oklch(0.55 0.12 40);\n  --theme-color-surface: oklch(0.98 0.01 80);\n}\n",
    "pages/index.liquid": page(
      "Home — Atelier",
      `<section class="bg-base-100 text-base-content" data-reveal><h1 class="font-heading">Clay, slowly</h1>
<img src="/media/studio.jpg" alt="The studio"></section>`,
    ),
    "pages/about.liquid": page("About — Atelier", `<section class="bg-base-200"><h2>Since 2009</h2></section>`),
    "parts/header.liquid": `<header class="navbar bg-base-100"><a href="/">Atelier</a> <a href="/about">About</a></header>`,
    "media/studio.jpg": Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
    "media/studio.json": JSON.stringify({
      alt: "A ceramic studio",
      credit: {
        license: "CC BY 4.0",
        author: "Sam",
        source: "Wikimedia Commons",
        sourceUrl: "https://commons.wikimedia.org/",
      },
    }),
    "package.json": packageJson(),
    "pnpm-lock.yaml": lockfile(),
    "scripts/reveal.js": `import { animate, inView } from "motion";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let stops = [];
export function start(root) {
  if (reduced()) return;
  for (const el of document.querySelectorAll("[data-reveal]")) stops.push(inView(el, () => animate(el, { opacity: [0, 1] })));
}
export function stop() { for (const s of stops) s(); stops = []; }
`,
    "styles/site.css": `@media (prefers-reduced-motion: no-preference) {
  [data-rise] { animation: rise 1s both; }
  @keyframes rise { from { opacity: 0; } }
}
.glow { box-shadow: 0 0 2rem oklch(from var(--color-primary) l c h / 0.4); border-color: color-mix(in oklch, var(--color-primary), transparent); }
`,
    ".spaka/skills/atelier-design/SKILL.md": `---
name: atelier-design
description: The Atelier template's design notes — read before adapting it.
---

# Atelier

Calm, generous spacing; sections rise into view (scripts/reveal.js).
`,
    "blocks/hero/hero-atelier/block.json": JSON.stringify({
      name: "Atelier hero",
      kind: "hero",
      description: "A large serif headline over the studio's picture.",
      tags: ["hero"],
      mood: ["elegant"],
      synonyms: ["hero", "headline", "banner", "en-tête", "accroche"],
    }),
    "blocks/hero/hero-atelier/block.liquid": `<section class="hero bg-base-200"><h1 class="text-5xl">Clay, slowly</h1></section>`,
    "pictures/cover.webp": Buffer.from("cover"),
    "pictures/hover.webp": Buffer.from("hover"),
    "pictures/pages/home-desktop.webp": Buffer.from("1"),
    "pictures/pages/home-phone.webp": Buffer.from("2"),
    "pictures/pages/about-desktop.webp": Buffer.from("3"),
    "pictures/pages/about-phone.webp": Buffer.from("4"),
    "README.md": "# Atelier\n",
    "TEMPLATE.md": `# Atelier

A calm studio site, for a ceramicist or a small workshop.

## How it is made

- \`/\`: the hero, then the studio's work.

## Pages

### Home (\`/\`)

The hero, then the studio's work.

### About (\`/about\`)

The studio's story.

When removed: the header's link to it goes.
`,
  };
}

function files(change: Record<string, string | Buffer | null> = {}): TemplateFiles {
  const all = { ...good(), ...change };
  return new Map(
    Object.entries(all)
      .filter((e): e is [string, string | Buffer] => e[1] !== null)
      .map(([path, value]) => [path, Buffer.isBuffer(value) ? value : Buffer.from(value)]),
  );
}

const check = (change: Record<string, string | Buffer | null> = {}, finished = true) =>
  checkTemplate(files(change), { finished });

const errorsOf = async (change: Record<string, string | Buffer | null>) => (await check(change)).errors.join("\n");
const warningsOf = async (change: Record<string, string | Buffer | null>) => (await check(change)).warnings.join("\n");

describe("a good template", () => {
  test("passes every check, with nothing to warn of", async () => {
    const result = await check();
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  test("is read with its blocks, packages, credits and pictures", async () => {
    const read = readTemplate(files());
    if (!("template" in read)) throw new Error(read.problems.join("; "));
    const { template } = read;
    expect(template.manifest.name).toBe("Atelier");
    expect(template.blocks.map((b) => b.id)).toEqual(["hero-atelier"]);
    expect(template.packages).toEqual([{ name: "motion", version: "14.9.0" }]);
    expect(template.credits).toEqual([
      { path: "media/studio.jpg", credit: expect.objectContaining({ license: "CC BY 4.0", author: "Sam" }) },
    ]);
    expect(template.pictures).toEqual({
      cover: "pictures/cover.webp",
      hover: "pictures/hover.webp",
      pages: [
        { page: "home", desktop: "pictures/pages/home-desktop.webp", phone: "pictures/pages/home-phone.webp" },
        { page: "about", desktop: "pictures/pages/about-desktop.webp", phone: "pictures/pages/about-phone.webp" },
      ],
    });
  });

  test("a new project copies its site's files, not its manifest, pictures or readme (Q240)", async () => {
    const copied = [...projectFiles(files({ "notes.txt": "mine", "tests/book.test.ts": "x" })).keys()];
    expect(copied).toContain("pages/index.liquid");
    expect(copied).toContain("blocks/hero/hero-atelier/block.liquid");
    expect(copied).toContain(".spaka/skills/atelier-design/SKILL.md");
    expect(copied).toContain("media/studio.json");
    // Its packages, installed when the website opens.
    expect(copied).toContain("package.json");
    expect(copied).toContain("pnpm-lock.yaml");
    for (const left of [
      "template.json",
      "TEMPLATE.md",
      "pictures/cover.webp",
      "README.md",
      "notes.txt",
      "tests/book.test.ts",
    ])
      expect(copied).not.toContain(left);
  });

  test("its package.json loses the name and version get-spaka/templates gives it (Q758)", () => {
    const named = packageJson({ motion: "14.9.0" }, { name: "@spaka-templates/atelier", version: "1.0.0" });
    const copied = JSON.parse(
      projectFiles(files({ "package.json": named }))
        .get("package.json")!
        .toString("utf8"),
    );
    expect(copied).toEqual({ private: true, type: "module", dependencies: { motion: "14.9.0" } });
    // A template made elsewhere keeps its package.json as it is.
    const own = packageJson({ motion: "14.9.0" }, { name: "my-site", version: "2.0.0" });
    expect(
      projectFiles(files({ "package.json": own }))
        .get("package.json")!
        .toString("utf8"),
    ).toBe(own);
  });
});

describe("read from a .zip or a folder alike", () => {
  test("a .zip gives back the same files, byte for byte, the same files making the same .zip", async () => {
    const zip = writeZip(files());
    expect(readTemplateZip(zip)).toEqual(files());
    expect(writeZip(files()).equals(zip)).toBe(true);
  });

  test("files already compressed (pictures, videos, fonts) are stored as they are, the others deflated (Q755)", async () => {
    const noise = Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7919) % 251));
    const written = new Map([
      ["media/hero.webp", noise],
      ["media/Team.JPG", noise],
      ["media/reel.mp4", noise],
      ["fonts/display.woff2", noise],
      ["pages/index.liquid", Buffer.from("<h1>Hello</h1>\n".repeat(200))],
      ["media/logo.svg", Buffer.from("<svg></svg>\n".repeat(200))],
    ]);
    const zip = writeZip(written);
    // Each entry's method, from the central directory: 0 stored, 8 deflated.
    const methods = new Map<string, number>();
    for (let at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); at >= 0; ) {
      const name = zip.toString("utf8", at + 46, at + 46 + zip.readUInt16LE(at + 28));
      methods.set(name, zip.readUInt16LE(at + 10));
      at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), at + 46);
    }
    expect(Object.fromEntries(methods)).toEqual({
      "fonts/display.woff2": 0,
      "media/Team.JPG": 0,
      "media/hero.webp": 0,
      "media/logo.svg": 8,
      "media/reel.mp4": 0,
      "pages/index.liquid": 8,
    });
    expect(readZip(zip)).toEqual(written);
    expect(writeZip(written).equals(zip)).toBe(true);
  });

  test("a .zip of the template's folder, as the Finder makes it, is read at that folder", async () => {
    const wrapped = new Map([...files()].map(([p, b]) => [`atelier/${p}`, b]));
    wrapped.set("__MACOSX/atelier/._template.json", Buffer.from("x"));
    expect(readTemplateZip(writeZip(wrapped))).toEqual(files());
  });

  test("a .zip with a file outside the template, damaged or too large is refused", async () => {
    const zip = writeZip(new Map([["pages/a.liquid", Buffer.from("aaaaaaaaaa")]]));
    // The path rewritten in place, in the local and central headers alike.
    const climbing = Buffer.from(zip.toString("latin1").replaceAll("pages/a.liquid", "../../a.liquid"), "latin1");
    expect(() => readZip(climbing)).toThrow(/outside the template/);
    const damaged = Buffer.from(zip);
    const at = 30 + "pages/a.liquid".length;
    damaged[at] = damaged[at]! ^ 0xff;
    expect(() => readZip(damaged)).toThrow(/damaged/);
    expect(() => readZip(zip, { files: 10, bytes: 5 })).toThrow(/more than/);
    expect(() => readZip(Buffer.from("not a zip at all, not even close to one"))).toThrow(/not a \.zip/);
  });

  test("a folder leaves out a project's own .spaka files and what is no template's", async () => {
    const dir = mkdtempSync(join(tmpdir(), "template-"));
    const extra = {
      ".spaka/project.json": '{"id":"x"}',
      ".spaka/history/1.json": "{}",
      ".git/HEAD": "ref",
      "node_modules/x/index.js": "",
      "pages/.DS_Store": "",
    };
    for (const [path, value] of [...files(), ...Object.entries(extra)]) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), value);
    }
    expect(readTemplateFolder(dir)).toEqual(files());
  });
});

describe("its checks", () => {
  test("its manifest", async () => {
    expect(await errorsOf({ "template.json": null })).toMatch(/no template\.json/);
    expect(await errorsOf({ "template.json": "{" })).toMatch(/not JSON/);
    expect(
      await errorsOf({ "template.json": JSON.stringify({ ...MANIFEST, id: "Atelier", category: "shop" }) }),
    ).toMatch(/id:[\s\S]*category:/);
    expect(
      await warningsOf({ "template.json": JSON.stringify({ ...MANIFEST, licence: "All rights reserved" }) }),
    ).toMatch(/not an open licence/);
  });

  test("its guide (Q299, Q304, Q306): there, with a section per page type, the home page first", async () => {
    expect(await warningsOf({ "TEMPLATE.md": null })).toMatch(/TEMPLATE\.md is missing/);
    expect(await warningsOf({ "TEMPLATE.md": "# Atelier\n\nA calm studio site.\n" })).toMatch(
      /TEMPLATE\.md has no "## Pages" section/,
    );
    const pages = (...sections: string[]) => `# Atelier\n\n## Pages\n\n${sections.join("\n\n")}\n`;
    expect(
      await warningsOf({ "TEMPLATE.md": pages("### Home (`/`)\n\nThe hero.", "### About (`/about`)\n\nThe story.") }),
    ).toBe("");
    expect(await warningsOf({ "TEMPLATE.md": pages("### Home (`/`)\n\nThe hero.") })).toMatch(
      /TEMPLATE\.md has no section for \/about under "## Pages" \(pages\/about\.liquid\)/,
    );
    expect(
      await warningsOf({ "TEMPLATE.md": pages("### About (`/about`)\n\nThe story.", "### Home (`/`)\n\nThe hero.") }),
    ).toMatch(/the home page's section \(`\/`\) comes first/);
    expect(
      await warningsOf({
        "TEMPLATE.md": pages(
          "### Home (`/`)\n\nThe hero.",
          "### About (`/about`)\n\nThe story.",
          "### Shop (`/shop`)\n\nGone.",
        ),
      }),
    ).toMatch(/"Shop" \(\/shop\) is no page type of the template/);
    expect(
      await warningsOf({
        "TEMPLATE.md": pages("### Home (`/`)\n\nThe hero.", "### About (`/about`)\n\nx", "### The shop"),
      }),
    ).toMatch(/"### The shop" under "## Pages" does not name its page type/);
    // An older template.json with questions is read without them.
    const old = { ...MANIFEST, questions: [{ question: "How?", options: [{ label: "A" }, { label: "B" }] }] };
    expect(await errorsOf({ "template.json": JSON.stringify(old) })).toBe("");
  });

  test("a home page and a theme", async () => {
    expect(await errorsOf({ "pages/index.liquid": null })).toMatch(/pages\/index\.liquid is missing/);
    expect(await errorsOf({ "theme.css": null })).toMatch(/theme\.css is missing/);
  });

  test("every page renders with no note", async () => {
    expect(await errorsOf({ "pages/about.liquid": page("About", "{% render 'nowhere' %}") })).toMatch(
      /pages\/about\.liquid|nowhere/,
    );
    expect(await errorsOf({ "pages/_drafts.liquid": page("Draft", "<p>x</p>") })).toMatch(/gets no address/);
    expect(await errorsOf({ "data/team/_datasource.yaml": "label: Team\nfields: [" })).toMatch(/data\/team/);
  });

  test("no script, style or link tag in its templates, and no data-theme", async () => {
    expect(await errorsOf({ "parts/header.liquid": "<header><script>alert(1)</script></header>" })).toMatch(
      /no <script>/,
    );
    expect(await errorsOf({ "pages/about.liquid": page("About", '<link rel="stylesheet" href="/x.css">') })).toMatch(
      /no <script>/,
    );
    expect(await errorsOf({ "parts/header.liquid": '<header data-theme="dark"></header>' })).toMatch(/data-theme/);
  });

  test("the theme's colors only (Q234), a color made from them being the theme's", async () => {
    expect(await errorsOf({ "parts/header.liquid": '<header class="bg-blue-600 text-white"></header>' })).toMatch(
      /bg-blue-600/,
    );
    expect(await errorsOf({ "parts/header.liquid": '<header style="color: #333"></header>' })).toMatch(/color: #333/);
    expect(await errorsOf({ "styles/site.css": ".a { background: rgb(255 0 0); }" })).toMatch(/rgb\(255 0 0\)/);
    expect(await errorsOf({ "styles/site.css": ".a { --glow: #ffcc00; }" })).toMatch(/#ffcc00/);
    expect(await errorsOf({ "styles/site.css": ".a { color: white; }" })).toMatch(/color: white/);
    expect(
      fixedColors(`.a { color: var(--color-primary); background: linear-gradient(to bottom, var(--color-base-100), transparent);
  box-shadow: 0 0 1rem oklch(from var(--color-primary) l c h / 0.3); mask: linear-gradient(black, transparent);
  border-color: color-mix(in oklch, var(--color-base-content) 20%, transparent); filter: url(#grain); }`),
    ).toEqual([]);
    // A font's name is not a color, even when it holds one.
    expect(
      fixedColors(`:root { --font-mono: "Red Hat Mono", ui-monospace; --font-body: 'Pink Sans', sans-serif; }`),
    ).toEqual([]);
    expect(fixedColors(`:root { --edge: red; }`)).toEqual(["--edge: red"]);
  });

  test("nothing taken from another site", async () => {
    expect(
      await errorsOf({ "pages/about.liquid": page("About", '<img src="https://example.com/a.jpg" alt="">') }),
    ).toMatch(/taken from another site/);
    expect(await errorsOf({ "styles/site.css": '@import url("https://fonts.example.com/a.css");' })).toMatch(
      /another site/,
    );
    expect(await errorsOf({ "styles/site.css": ".a { background-image: url(https://example.com/a.png); }" })).toMatch(
      /another site/,
    );
    // A link to another site is a link, not something taken from it.
    expect(
      await errorsOf({
        "parts/header.liquid": '<header><a href="https://instagram.com/atelier">Instagram</a></header>',
      }),
    ).toBe("");
  });

  test("a generated image says its model and prompt in place of credits, and the app that knows it (Q432)", async () => {
    const generated = {
      alt: "A loaf on linen",
      generated: {
        model: "gemini/gemini-nano-banana-2.1",
        prompt: "A loaf on linen",
        date: "2026-11-21T09:00:00.000Z",
      },
    };
    expect(
      await errorsOf({
        "template.json": JSON.stringify({ ...MANIFEST, app: undefined }),
        "media/studio.json": JSON.stringify(generated),
      }),
    ).toMatch(
      /media\/studio\.jpg is generated: it needs Spaka 0\.2\.0 or later: add "app": "0\.2\.0" to template\.json/,
    );
    const manifest = JSON.stringify(MANIFEST);
    expect(await errorsOf({ "template.json": manifest, "media/studio.json": JSON.stringify(generated) })).toBe("");
    expect(
      await errorsOf({
        "template.json": manifest,
        "media/studio.json": JSON.stringify({ ...generated, generated: { ...generated.generated, prompt: " " } }),
      }),
    ).toMatch(/media\/studio\.jpg is generated: media\/studio\.json gives the model and the prompt/);
  });

  test("each image credited, under a licence a business site may use (Q231)", async () => {
    expect(await errorsOf({ "media/studio.json": null })).toMatch(/media\/studio\.jpg has no credit/);
    expect(
      await errorsOf({
        "media/studio.json": JSON.stringify({ alt: "x", credit: { license: "CC BY-NC 4.0", author: "Sam" } }),
      }),
    ).toMatch(/forbids a business site/);
    expect(
      await errorsOf({ "media/studio.json": JSON.stringify({ alt: "x", credit: { license: "CC BY 4.0" } }) }),
    ).toMatch(/asks for its author/);
    expect(await warningsOf({ "media/studio.json": JSON.stringify({ credit: { license: "CC0" } }) })).toMatch(
      /alternative text/,
    );
  });

  test("its packages at their exact versions, with the lockfile pnpm wrote, never GSAP, for Spaka 0.2.0 (Q542, Q543, Q546)", async () => {
    expect(await errorsOf({ "package.json": packageJson({ motion: "^14.9.0" }) })).toMatch(
      /package\.json: motion: its exact version, such as 1\.2\.3, not "\^14\.9\.0"/,
    );
    expect(await errorsOf({ "package.json": packageJson({ motion: "latest" }) })).toMatch(/its exact version/);
    expect(await errorsOf({ "package.json": packageJson({ motion: "15.0.0-beta.1" }) })).toMatch(/its exact version/);
    expect(await errorsOf({ "package.json": packageJson({ motion: "14.9.0", gsap: "3.12.5" }) })).toMatch(/never GSAP/);
    expect(await errorsOf({ "package.json": packageJson({ motion: "14.9.0", "@gsap/react": "2.1.2" }) })).toMatch(
      /never GSAP/,
    );
    expect(await errorsOf({ "package.json": packageJson(undefined, { scripts: { postinstall: "x" } }) })).toMatch(
      /"scripts": a template's package\.json holds its dependencies only/,
    );
    expect(await errorsOf({ "package.json": packageJson(undefined, { devDependencies: { vite: "8.3.8" } }) })).toMatch(
      /"devDependencies"/,
    );
    expect(await errorsOf({ "package.json": "{" })).toMatch(/package\.json is not JSON/);
    // In get-spaka/templates, its name and version for Changesets, the version template.json's (Q758).
    expect(
      await errorsOf({
        "package.json": packageJson(undefined, { name: "@spaka-templates/atelier", version: "1.0.0" }),
      }),
    ).toBe("");
    expect(
      await errorsOf({
        "package.json": packageJson(undefined, { name: "@spaka-templates/atelier", version: "1.0.1" }),
      }),
    ).toMatch(/package\.json: version "1\.0\.1", template\.json 1\.0\.0/);
    expect(
      await errorsOf({ "package.json": packageJson(undefined, { name: "@spaka-templates/reel", version: "1.0.0" }) }),
    ).toMatch(/its name is @spaka-templates\/atelier/);
    // An imported template, made from a published one under another id, is not held to it.
    const imported = { "package.json": packageJson(undefined, { name: "@spaka-templates/reel", version: "2.0.0" }) };
    expect((await check(imported, false)).errors.join("\n")).not.toMatch(/@spaka-templates|version "2\.0\.0"/);
    expect(await errorsOf({ "pnpm-lock.yaml": null })).toMatch(
      /pnpm-lock\.yaml is missing: install the packages with pnpm template:install/,
    );
    expect(await errorsOf({ "pnpm-lock.yaml": lockfile({ motion: "14.8.0" }) })).toMatch(
      /pnpm-lock\.yaml does not say what package\.json does \(motion\)/,
    );
    expect(await errorsOf({ "pnpm-lock.yaml": lockfile({ motion: "14.9.0", lenis: "1.3.27" }) })).toMatch(
      /does not say what package\.json does \(lenis\)/,
    );
    expect(await errorsOf({ "pnpm-lock.yaml": "lockfileVersion: '6.0'\n" })).toMatch(/lockfile format 9/);
    expect(await errorsOf({ "package.json": null })).toMatch(/pnpm-lock\.yaml without a package\.json/);
    expect(await errorsOf({ "template.json": JSON.stringify({ ...MANIFEST, app: undefined }) })).toMatch(
      /packages need Spaka 0\.2\.0 or later: add "app": "0\.2\.0" to template\.json/,
    );
    // At its root only.
    expect(await errorsOf({ "blocks/hero/hero-atelier/package.json": "{}" })).toMatch(/are at its root/);
    // Its libraries by their address are no longer read.
    expect(await errorsOf({ "scripts/libraries.json": "[]" })).toMatch(
      /scripts\/libraries\.json is no longer read: list its libraries in package\.json/,
    );
  });

  test("its modules import the packages package.json lists, by their names, never from an address", async () => {
    expect(
      await errorsOf({
        "scripts/carousel.js": 'import EmblaCarousel from "embla-carousel";\nexport function start() {}',
      }),
    ).toMatch(/scripts\/carousel\.js imports embla-carousel, which package\.json does not list/);
    expect(
      await errorsOf({ "scripts/gl.js": 'import { Renderer } from "https://esm.sh/ogl";\nexport function start() {}' }),
    ).toMatch(/https:\/\/esm\.sh\/ogl is imported from an address: list the package in package\.json/);
    expect(await errorsOf({ "scripts/bad.js": 'import x from "Not/A/Name";\nexport function start() {}' })).toMatch(
      /"Not\/A\/Name" is not the name of a package/,
    );
    // A path inside a package it lists, and a file of its own, are fine.
    expect(
      await errorsOf({
        "scripts/lib/ease.js": 'export { cubicBezier } from "motion";',
        "scripts/rise.js":
          'import { animate } from "motion/mini";\nimport { cubicBezier } from "./lib/ease.js";\nexport function start() {}',
      }),
    ).toBe("");
    expect(await warningsOf({ "scripts/reveal.js": "export function start() {}" })).toMatch(
      /package\.json lists motion, which no script imports: remove it/,
    );
  });

  test("each module exports start, and leaves movement out under reduced motion", async () => {
    expect(await errorsOf({ "scripts/reveal.js": "export function begin() {}" })).toMatch(/exports start\(root\)/);
    expect(await errorsOf({ "scripts/split.js": "export const start = () => {};" })).toBe("");
    expect(
      await warningsOf({ "scripts/move.js": "export function start() { requestAnimationFrame(() => {}); }" }),
    ).toMatch(/prefers-reduced-motion/);
    expect(
      await warningsOf({
        "scripts/rise.js": 'export function start() { Motion.animate(el, { opacity: 1, transform: "none" }); }',
      }),
    ).toMatch(/shrinks the element/);
    expect(
      await warningsOf({ "scripts/track.js": 'export function start() { fetch("https://tracker.example.com/hit"); }' }),
    ).toMatch(/reaches https:\/\/tracker/);
  });

  test("its stylesheet animates under no-preference, and hides nothing a script must show", async () => {
    expect(await warningsOf({ "styles/site.css": ".a { animation: spin 2s infinite; }" })).toMatch(
      /prefers-reduced-motion/,
    );
    expect(await warningsOf({ "styles/site.css": "[data-reveal] { opacity: 0; }" })).toMatch(/hides something/);
  });

  test("its design notes, named after it (Q239)", async () => {
    expect(await errorsOf({ ".spaka/skills/atelier-design/SKILL.md": null })).toMatch(/design notes/);
    expect(
      await errorsOf({ ".spaka/skills/atelier-design/SKILL.md": "---\nname: other-design\ndescription: x\n---\n" }),
    ).toMatch(/its name is atelier-design/);
  });

  test("its blocks describe themselves and render once dropped into its pages (Q235)", async () => {
    expect(await errorsOf({ "blocks/hero/hero-atelier/block.json": "{" })).toMatch(
      /blocks\/hero\/hero-atelier: block\.json is not JSON/,
    );
    expect(
      await errorsOf({ "blocks/hero/hero-atelier/block.liquid": "<section>{% render 'nowhere' %}</section>" }),
    ).toMatch(/hero-atelier, dropped into a page/);
    expect(
      await errorsOf({ "blocks/hero/hero-atelier/block.liquid": '<section class="text-white">x</section>' }),
    ).toMatch(/text-white/);
  });

  test("its pictures: required once finished, a warning while it is made", async () => {
    const none = { "pictures/cover.webp": null, "pictures/pages/about-phone.webp": null };
    expect(await errorsOf(none)).toMatch(
      /pictures\/cover\.webp, pictures\/pages\/about-\{desktop,phone\}\.webp[\s\S]*template:shoot/,
    );
    const making = await check(none, false);
    expect(making.errors).toEqual([]);
    expect(making.warnings.join("\n")).toMatch(/template:shoot/);
  });

  test("its pictures: the first record's page of each page per record, not the others'", async () => {
    const projects = {
      "data/projects/_datasource.yaml":
        "label: Projects\nfields:\n  - name: title\n    kind: text\norder: [kiln, vases]\n",
      "data/projects/kiln.md": '---\ntitle: "The kiln"\n---\n',
      "data/projects/vases.md": '---\ntitle: "Vases"\n---\n',
      "pages/work/[projects].liquid": page(
        "{{ record.title }} — Atelier",
        "<section><h1>{{ record.title }}</h1></section>",
      ),
    };
    expect(await errorsOf(projects)).toMatch(/pictures\/pages\/work-kiln-\{desktop,phone\}\.webp/);
    expect(await errorsOf(projects)).not.toMatch(/work-vases/);
    expect(
      await errorsOf({
        ...projects,
        "pictures/pages/work-kiln-desktop.webp": Buffer.from("5"),
        "pictures/pages/work-kiln-phone.webp": Buffer.from("6"),
      }),
    ).toBe("");
  });

  describe("its server modules (Q511)", () => {
    const server = {
      "server/conditions.ts": `export const cache = "30m";
import type { Spot } from "./types.ts";
export async function load(args: { lat: number }) {
  const answer = await fetch("https://api.open-meteo.com/v1/forecast");
  return { call: "Clean.", spot: args as unknown as Spot };
}
`,
      "server/types.ts": "export type Spot = { lat: number };\n",
      "server/book.ts": `import { animate } from "motion";
export async function action(fields: Record<string, string>, { sql }) {
  await sql.run("UPDATE seats SET taken = taken + 1 WHERE session = ?", fields.session);
  return "Booked.";
}
`,
      "server/migrations/0001-seats.sql": "CREATE TABLE seats (session TEXT PRIMARY KEY, taken INTEGER NOT NULL);\n",
      "scripts/reveal.js": "export function start() {}",
      "pages/index.liquid": page(
        "Home — Atelier",
        `{% load conditions lat: 37.6 %}<section class="bg-base-100">{% if conditions %}<h1>{{ conditions.call }}</h1>{% else %}<h1>We call it at 7.</h1>{% endif %}</section>`,
      ),
    };

    test("its pages render as when the service does not answer, a module importing a package counting as its use", async () => {
      const result = await check(server);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    });

    test("a load names a module of server/ that exports one", async () => {
      expect(
        await errorsOf({
          ...server,
          "pages/about.liquid": page("About — Atelier", "{% load tides %}<section></section>"),
        }),
      ).toMatch(/pages\/about\.liquid \(\/about\): load tides: there is no server module named tides/);
      expect(
        await errorsOf({
          ...server,
          "pages/about.liquid": page("About — Atelier", "{% load book %}<section></section>"),
        }),
      ).toMatch(/load book: server\/book exports no load function/);
    });

    test("its imports: packages package.json lists, its own files with their extensions", async () => {
      expect(
        await errorsOf({
          ...server,
          "server/calendar.ts": 'import ical from "ical-generator";\nexport function route() {}',
        }),
      ).toMatch(/server\/calendar\.ts imports ical-generator, which package\.json does not list/);
      expect(
        await errorsOf({ ...server, "server/calendar.ts": 'import { a } from "./types";\nexport function route() {}' }),
      ).toMatch(/server\/calendar\.ts imports "\.\/types" without its extension/);
      expect(
        await errorsOf({
          ...server,
          "server/calendar.ts": 'import { a } from "https://esm.sh/x";\nexport function route() {}',
        }),
      ).toMatch(/https:\/\/esm\.sh\/x is imported from an address/);
      expect(
        await errorsOf({
          ...server,
          "server/calendar.ts": 'import { createHash } from "node:crypto";\nexport function route() {}',
        }),
      ).toBe("");
    });

    test("an action's limit is read as Spaka reads it (Q633)", async () => {
      const book = (limit: string) =>
        server["server/book.ts"].replace(
          "export async function action",
          `export const limit = "${limit}";\nexport async function action`,
        );
      expect(await errorsOf({ ...server, "server/book.ts": book("30/10m") })).toBe("");
      expect(await errorsOf({ ...server, "server/book.ts": book("30 a minute") })).toMatch(
        /server\/book\.ts: server\/book exports limit = "30 a minute", which Spaka cannot read: write it as sends\/time/,
      );
      expect(
        await warningsOf({
          ...server,
          "server/conditions.ts": `export const limit = "30/10m";\n${server["server/conditions.ts"]}`,
        }),
      ).toMatch(/server\/conditions\.ts: its limit counts an action's sends, and it exports no action/);
    });

    test("a task's schedule and zone are read as Spaka reads them (Q653, Q654)", async () => {
      const remind = (head: string) => ({
        ...server,
        "server/remind.ts": `${head}\nexport async function task({ sql }) { await sql.run("DELETE FROM seats"); }`,
      });
      expect(await errorsOf(remind('export const schedule = "0 9 * * mon-fri";'))).toBe("");
      expect(
        await errorsOf(
          remind('const schedule = "0 9 * * *";\nexport const timezone = "Europe/Paris";\nexport { schedule };'),
        ),
      ).toBe("");
      expect(await errorsOf(remind(""))).toMatch(
        /server\/remind\.ts exports a task but no schedule: add export const schedule = "0 9 \* \* \*"/,
      );
      expect(await errorsOf(remind('export const schedule = "each morning";'))).toMatch(
        /server\/remind\.ts: server\/remind exports schedule = "each morning", which Spaka cannot read: write cron's five fields/,
      );
      expect(await errorsOf(remind('export const schedule = "0 9 * * *";\nexport const timezone = "Paris";'))).toMatch(
        /server\/remind\.ts: server\/remind exports timezone = "Paris", which is not a time zone Spaka knows/,
      );
    });

    test("its migrations, then its seeds, pass on a new database (Q636)", async () => {
      const seeded = {
        ...server,
        "server/seeds/0001-seats.sql": "INSERT INTO seats (session, taken) VALUES ('sat-9am', 3), ('sat-11am', 0);\n",
      };
      expect(await errorsOf(seeded)).not.toMatch(/server\/(?:seeds|migrations)\//);
      expect(await warningsOf(seeded)).not.toMatch(/seeds\/0001-seats\.sql/);
      expect(
        await errorsOf({ ...seeded, "server/seeds/0002-more.sql": "INSERT INTO places (name) VALUES ('hall');\n" }),
      ).toMatch(
        /server\/seeds\/0002-more\.sql: it fails on a new database, after the migrations: no such table: places/,
      );
      expect(
        await errorsOf({ ...seeded, "server/migrations/0002-broken.sql": "ALTER TABLE nowhere ADD COLUMN x;\n" }),
      ).toMatch(/server\/migrations\/0002-broken\.sql: it fails on a new database: no such table: nowhere/);
    });

    test("server/ holds modules, migrations and seeds, for Spaka 0.2.0", async () => {
      expect(await warningsOf({ ...server, "server/notes.txt": "x" })).toMatch(
        /server\/notes\.txt: server\/ holds modules \(\.ts, \.js\), migrations \(migrations\/\*\.sql\) and seeds \(seeds\/\*\.sql\) only/,
      );
      const { app: _app, ...older } = MANIFEST;
      expect(
        await errorsOf({
          ...server,
          "package.json": null,
          "pnpm-lock.yaml": null,
          "server/book.ts": "export function action() {}",
          "template.json": JSON.stringify(older),
        }),
      ).toMatch(/server modules need Spaka 0\.2\.0 or later: add "app": "0\.2\.0" to template\.json/);
    });
  });

  test("what is no template's is named, programs refused", async () => {
    expect(await warningsOf({ "notes.txt": "x" })).toMatch(/notes\.txt is not part of a template/);
    // An app template's tests are its own, never a site's (Q666).
    expect(await warningsOf({ "tests/sheet.test.ts": "import { test } from 'vitest';" })).not.toMatch(/tests/);
    expect(await errorsOf({ "scripts/install.sh": "rm -rf /" })).toMatch(/no programs/);
    expect(await errorsOf({ "media/glaze.wasm": "x" })).toMatch(/no programs/);
  });
});

test("the checks' own template, a folder on disk with its pictures, passes as a finished one", async () => {
  const result = await checkTemplate(
    readTemplateFolder(join(__dirname, "../../../../../e2e/fixtures/templates/atelier")),
    {
      finished: true,
    },
  );
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.template?.pictures.pages.map((p) => p.page)).toEqual(["home", "about"]);
});

// The app's own templates, each a finished one, its folder named after its id.
const TEMPLATES = join(__dirname, "../../../templates");
const shipped = existsSync(TEMPLATES)
  ? readdirSync(TEMPLATES, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(TEMPLATES, e.name, "template.json")))
      .map((e) => e.name)
  : [];

describe.runIf(shipped.length > 0).each(shipped)("the app's template %s", (id) => {
  test("passes every check as a finished template", async () => {
    const result = await checkTemplate(readTemplateFolder(join(TEMPLATES, id)), { finished: true });
    expect(result.errors).toEqual([]);
    expect(result.template?.manifest.id).toBe(id);
  });
});
