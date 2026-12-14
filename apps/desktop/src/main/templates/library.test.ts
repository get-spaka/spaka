// The start screen's templates (Q249, Q264): Spaka's own and the maker's
// imported ones; an import read, shown, then added. A packaged app's, from
// templates.spaka.app (Q247, Q560): the catalogue and pictures shipped, the
// catalogue read again, a template downloaded when needed, checked against its
// sha256, kept in the cache. Of a template's versions, the newest the app's
// version opens (Q368).
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { slow } from "../test-wait";
import { checkTemplate } from "./check";
import { pagePicture, shownPages } from "./large";
import { TemplateLibrary } from "./library";
import { MANIFEST } from "./manifest";
import {
  folderBucket,
  PUBLISHED_FORMAT,
  type PublishedCatalogue,
  type PublishedEntry,
  planPublish,
  publish,
} from "./publish";
import { CHANGELOG, readTemplateFolder } from "./reader";
import { CATALOGUE_FILE } from "./release";
import { writeZip } from "./zip";

const BUILT_IN = join(import.meta.dirname, "../../../templates");
const scratch = () => mkdtempSync(join(tmpdir(), "spaka-templates-"));
const APP = "0.2.0";

/** Beacon, copied under another id, as an outside author's template. */
function outsideTemplate(id: string): string {
  const dir = join(scratch(), id);
  cpSync(join(BUILT_IN, "beacon"), dir, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(dir, "template.json"), "utf8"));
  writeFileSync(join(dir, "template.json"), JSON.stringify({ ...manifest, id, name: "Lighthouse" }));
  const skills = join(dir, ".spaka/skills");
  renameSync(join(skills, "beacon-design"), join(skills, `${id}-design`));
  const skill = join(skills, `${id}-design/SKILL.md`);
  writeFileSync(skill, readFileSync(skill, "utf8").replace("name: beacon-design", `name: ${id}-design`));
  return dir;
}

describe("the templates to start from", () => {
  test("every template, by name (Q396)", async () => {
    const list = new TemplateLibrary({ folder: BUILT_IN }, scratch()).list();
    const names = list.map((t) => t.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(list.every((t) => !t.imported)).toBe(true);
    expect(list.map((t) => t.id)).toContain("reel");
  });

  test("a picture as a data URL; a template or picture it does not have, none", async () => {
    const library = new TemplateLibrary({ folder: BUILT_IN }, scratch());
    expect(await library.picture("reel", "cover")).toMatch(/^data:image\/webp;base64,/);
    expect(await library.picture("reel", "hover")).toMatch(/^data:image\/webp;base64,/);
    expect(await library.picture("nothing", "cover")).toBeNull();
    await expect(library.dir("../reel")).rejects.toThrow(/no such template/);
  });

  test("an import is read and shown first, then added, listed as imported", async () => {
    const imported = scratch();
    const library = new TemplateLibrary({ folder: BUILT_IN }, imported);
    const answer = await library.read(outsideTemplate("lighthouse"));
    if (!("token" in answer)) throw new Error(answer.problems.join("\n"));
    expect(answer.template).toMatchObject({ id: "lighthouse", name: "Lighthouse", imported: true });
    expect(answer.cover).toMatch(/^data:image\/webp/);
    expect(answer.pages.length).toBeGreaterThan(0);
    // Not added until the maker says so.
    expect(library.get("lighthouse")).toBeUndefined();
    expect(library.accept(answer.token).id).toBe("lighthouse");
    expect(library.get("lighthouse")).toMatchObject({ imported: true });
    expect(await library.dir("lighthouse")).toBe(join(imported, "lighthouse"));
    expect(() => library.accept(answer.token)).toThrow(/import it again/);
  });

  test("an import refused: not a template, or named as one of Spaka's", async () => {
    const library = new TemplateLibrary({ folder: BUILT_IN }, scratch());
    const empty = scratch();
    expect(await library.read(empty)).toEqual({ problems: [expect.stringMatching(/template\.json/)] });
    expect(await library.read(join(BUILT_IN, "beacon"))).toEqual({
      problems: [expect.stringMatching(/already has a template named "beacon"/)],
    });
  });
});

const URL = "https://templates.example";

/** Its packages' online check (check-packages.ts), as if npm and OSV found nothing to say. */
const OFFLINE = { packages: async () => [] };

/** templates.spaka.app as a folder: what a publish wrote (Q560). */
async function published(ids = ["beacon", "reel"], out = scratch(), online: PublishedCatalogue = NONE) {
  const root = scratch();
  for (const id of ids) cpSync(join(BUILT_IN, id), join(root, id), { recursive: true });
  const plan = await planPublish(root, online, OFFLINE);
  await publish(plan, folderBucket(out));
  return { root, out, catalogue: plan.catalogue };
}
const NONE: PublishedCatalogue = { format: PUBLISHED_FORMAT, templates: [] };

/** The address's server: each file at its path; offline, it throws; `broken`, a file with a byte changed. */
function server(out: string) {
  const asked: string[] = [];
  const state = { offline: false, broken: undefined as string | undefined };
  const fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    if (state.offline) throw new TypeError("fetch failed");
    const path = url.slice(URL.length + 1);
    if (!path || path.includes("..") || !existsSync(join(out, path))) return new Response("Not Found", { status: 404 });
    let bytes = readFileSync(join(out, path));
    if (path === state.broken) {
      bytes = Buffer.from(bytes);
      const middle = bytes.length >> 1;
      bytes[middle] = (bytes[middle] ?? 0) ^ 0xff;
    }
    return new Response(bytes);
  }) as typeof globalThis.fetch;
  return { fetch, asked, state };
}

/** The catalogue and the pictures shipped with the app, as template:snapshot takes them. */
function snapshotOf(out: string, catalogue: PublishedCatalogue): string {
  const dir = scratch();
  writeFileSync(join(dir, CATALOGUE_FILE), JSON.stringify(catalogue));
  for (const t of catalogue.templates)
    for (const path of [t.cover, t.hover])
      if (path) {
        mkdirSync(join(dir, path, ".."), { recursive: true });
        writeFileSync(join(dir, path), readFileSync(join(out, path)));
      }
  return dir;
}

// A publish checks and zips whole templates: longer than a test's usual time on a slow runner.
describe("the templates of a packaged app, from templates.spaka.app (Q560)", { timeout: slow(60_000) }, () => {
  test("listed from the catalogue shipped, their pictures with it, offline", async () => {
    const { out, catalogue } = await published();
    const { fetch, asked, state } = server(out);
    state.offline = true;
    const library = new TemplateLibrary(
      { url: URL, snapshot: snapshotOf(out, catalogue), cache: scratch(), fetch, app: APP },
      scratch(),
    );
    expect(await library.refresh()).toBe(false);
    expect(library.list().map((t) => t.id)).toEqual(["beacon", "reel"]);
    expect(await library.picture("reel", "hover")).toMatch(/^data:image\/webp;base64,/);
    expect(asked.filter((u) => u.endsWith(".webp"))).toEqual([]);
    // A template is downloaded only when it is needed, and it cannot be offline.
    await expect(library.dir("reel")).rejects.toThrow(/Reel could not be downloaded: check the connection/);
  });

  test("a template downloaded once, from its version's folder, checked, then read from the cache", async () => {
    const { out, catalogue } = await published();
    const { fetch, asked } = server(out);
    const cache = scratch();
    const library = new TemplateLibrary(
      { url: URL, snapshot: snapshotOf(out, catalogue), cache, fetch, app: APP },
      scratch(),
    );
    const [first, again] = await Promise.all([library.dir("reel"), library.dir("reel")]);
    expect(first).toBe(again);
    expect(first.startsWith(cache)).toBe(true);
    expect(JSON.parse(readFileSync(join(first, "template.json"), "utf8")).id).toBe("reel");
    expect(existsSync(join(first, "pages/index.liquid"))).toBe(true);
    expect(existsSync(join(first, CHANGELOG))).toBe(false);
    expect(await library.dir("reel")).toBe(first);
    const reel = catalogue.templates.find((t) => t.id === "reel")!;
    expect(asked.filter((u) => u.endsWith(".zip"))).toEqual([`${URL}/templates/reel/${reel.version}/template.zip`]);
  });

  test("a download that did not arrive whole is refused", async () => {
    const { out, catalogue } = await published();
    const { fetch, state } = server(out);
    state.broken = catalogue.templates.find((t) => t.id === "beacon")!.zip.path;
    const cache = scratch();
    const library = new TemplateLibrary(
      { url: URL, snapshot: snapshotOf(out, catalogue), cache, fetch, app: APP },
      scratch(),
    );
    await expect(library.dir("beacon")).rejects.toThrow(/Beacon did not arrive whole/);
    expect(existsSync(join(cache, "templates/beacon"))).toBe(false);
  });

  test("the catalogue read at the start replaces the shipped one, and is kept for the next start", async () => {
    const first = await published(["beacon"]);
    const snapshot = snapshotOf(first.out, first.catalogue);
    // A new version of Beacon published since.
    // In template.json and in package.json, as the release pull request writes it (Q758).
    for (const name of ["template.json", "package.json"]) {
      const file = join(first.root, "beacon", name);
      const json = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
      if (json && (name === "template.json" || "version" in json))
        writeFileSync(file, JSON.stringify({ ...json, version: "9.0.0" }));
    }
    const changelog = join(first.root, "beacon", CHANGELOG);
    // Its entry above the newest one, under the title.
    writeFileSync(
      changelog,
      readFileSync(changelog, "utf8").replace(/^## /m, "## 9.0.0\n\n- feat: a test's version.\n\n## "),
    );
    await publish(await planPublish(first.root, first.catalogue, OFFLINE), folderBucket(first.out));
    const { fetch, asked, state } = server(first.out);
    const cache = scratch();
    const library = new TemplateLibrary({ url: URL, snapshot, cache, fetch, app: APP }, scratch());
    expect(await library.refresh()).toBe(true);
    expect(asked[0]).toBe(`${URL}/catalogue.json`);
    expect(library.list().map((t) => `${t.id}@${t.version}`)).toEqual(["beacon@9.0.0"]);
    // Its pictures are not shipped: downloaded from its version's folder, then kept.
    expect(await library.picture("beacon", "cover")).toMatch(/^data:image\/webp/);
    expect(asked).toContain(`${URL}/templates/beacon/9.0.0/cover.webp`);
    expect(await library.dir("beacon")).toBe(join(cache, "templates/beacon/9.0.0"));
    // The next start, offline, has it still.
    state.offline = true;
    const next = new TemplateLibrary({ url: URL, snapshot, cache, fetch, app: APP }, scratch());
    expect(await next.refresh()).toBe(false);
    expect(next.list().map((t) => t.version)).toEqual(["9.0.0"]);
    expect(await next.dir("beacon")).toBe(join(cache, "templates/beacon/9.0.0"));
    expect(await next.picture("beacon", "cover")).toMatch(/^data:image\/webp/);
  });

  test("a catalogue of the releases' format, cached by an earlier app, is not read: the shipped one is", async () => {
    const { out, catalogue } = await published(["reel"]);
    const cache = scratch();
    writeFileSync(
      join(cache, CATALOGUE_FILE),
      JSON.stringify({ format: 1, release: "v17", templates: [], earlier: [] }),
    );
    const library = new TemplateLibrary(
      { url: URL, snapshot: snapshotOf(out, catalogue), cache, fetch: server(out).fetch, app: APP },
      scratch(),
    );
    expect(library.list().map((t) => t.id)).toEqual(["reel"]);
  });

  test("an imported template named as one of the catalogue's is refused", async () => {
    const { out, catalogue } = await published();
    const library = new TemplateLibrary(
      { url: URL, snapshot: snapshotOf(out, catalogue), cache: scratch(), fetch: server(out).fetch, app: APP },
      scratch(),
    );
    const dir = join(scratch(), "beacon");
    mkdirSync(dir);
    cpSync(join(BUILT_IN, "beacon"), dir, { recursive: true });
    expect(await library.read(dir)).toEqual({
      problems: [expect.stringMatching(/already has a template named "beacon"/)],
    });
  });
});

describe("the version of a template an app takes (Q368)", () => {
  /**
   * Aspect as published: 1.0.0, which any app opens, beside 1.1.0, which
   * needs app 0.2.0; and Tomorrow, which no app of today opens. The app ships
   * the catalogue alone, its pictures downloaded when shown.
   */
  function catalogueOfAspect(
    later: (version: (id: string, v: string, app?: string) => PublishedEntry) => PublishedEntry[] = () => [],
  ) {
    const files = readTemplateFolder(join(BUILT_IN, "aspect"));
    const { app: _, ...manifest } = JSON.parse(files.get(MANIFEST)!.toString("utf8"));
    const out = scratch();
    const put = (path: string, bytes: Buffer) => {
      mkdirSync(join(out, path, ".."), { recursive: true });
      writeFileSync(join(out, path), bytes);
    };
    const version = (id: string, v: string, app?: string): PublishedEntry => {
      const m = { ...manifest, id, version: v, ...(app ? { app } : {}) };
      const zip = writeZip(
        new Map(
          [...files, [MANIFEST, Buffer.from(JSON.stringify(m))] as const].filter(([p]) => !p.startsWith("pictures/")),
        ),
      );
      const folder = `templates/${id}/${v}`;
      put(`${folder}/template.zip`, zip);
      put(`${folder}/cover.webp`, files.get("pictures/cover.webp")!);
      return {
        ...m,
        zip: {
          path: `${folder}/template.zip`,
          sha256: createHash("sha256").update(zip).digest("hex"),
          size: zip.length,
        },
        cover: `${folder}/cover.webp`,
      };
    };
    const catalogue: PublishedCatalogue = {
      format: PUBLISHED_FORMAT,
      templates: [
        ...later(version),
        version("aspect", "1.1.0", "0.2.0"),
        version("aspect", "1.0.0"),
        { ...version("tomorrow", "3.0.0", "9.0.0"), name: "Tomorrow" },
      ],
    };
    put(CATALOGUE_FILE, Buffer.from(JSON.stringify(catalogue)));
    const snapshot = scratch();
    writeFileSync(join(snapshot, CATALOGUE_FILE), JSON.stringify(catalogue));
    const { fetch, asked } = server(out);
    const library = (app: string) =>
      new TemplateLibrary({ url: URL, snapshot, cache: scratch(), app, fetch }, scratch());
    return { library, asked };
  }

  test("an app before 0.2.0 takes Aspect 1.0.0", async () => {
    const { library, asked } = catalogueOfAspect();
    const app = library("0.1.0");
    expect(app.list().map((t) => `${t.id}@${t.version}`)).toEqual(["aspect@1.0.0"]);
    const dir = await app.dir("aspect");
    expect(JSON.parse(readFileSync(join(dir, MANIFEST), "utf8")).version).toBe("1.0.0");
    expect(await app.picture("aspect", "cover")).toMatch(/^data:image\/webp/);
    expect(asked).toEqual([`${URL}/templates/aspect/1.0.0/template.zip`, `${URL}/templates/aspect/1.0.0/cover.webp`]);
  });

  test("an app of 0.2.0 or later takes Aspect 1.1.0, the catalogue read again or not", async () => {
    const { library, asked } = catalogueOfAspect();
    for (const version of ["0.2.0", "0.2.1-beta.1", "1.0.0"]) {
      const app = library(version);
      if (version === "1.0.0") await app.refresh();
      expect(app.list().map((t) => `${t.id}@${t.version}`)).toEqual(["aspect@1.1.0"]);
    }
    const app = library("0.2.0");
    expect(JSON.parse(readFileSync(join(await app.dir("aspect"), MANIFEST), "utf8"))).toMatchObject({
      version: "1.1.0",
      app: "0.2.0",
    });
    expect(asked).toContain(`${URL}/templates/aspect/1.1.0/template.zip`);
  });

  test("a template with no version the app opens is not shown", async () => {
    const { library } = catalogueOfAspect();
    const app = library("0.2.0");
    expect(app.get("tomorrow")).toBeUndefined();
    await expect(app.dir("tomorrow")).rejects.toThrow(/no such template/);
    expect(await app.picture("tomorrow", "cover")).toBeNull();
  });

  test("a version of a category the app does not know is passed over: it takes the one before (Q629)", async () => {
    // As Pocket, Covered and Heats in `product` are to the apps before it: their catalogue still read.
    const { library, asked } = catalogueOfAspect((version) => [
      { ...version("aspect", "1.2.0", "0.2.0"), category: "a-later-category" as never },
    ]);
    const app = library("0.2.0");
    await app.refresh();
    expect(app.list().map((t) => `${t.id}@${t.version}`)).toEqual(["aspect@1.1.0"]);
    expect(JSON.parse(readFileSync(join(await app.dir("aspect"), MANIFEST), "utf8")).version).toBe("1.1.0");
    expect(asked.filter((u) => u.endsWith(".zip"))).toEqual([`${URL}/templates/aspect/1.1.0/template.zip`]);
  });

  test("a template that uses the images field kind says it needs app 0.2.0", async () => {
    const files = readTemplateFolder(join(BUILT_IN, "aspect"));
    const { app: _, ...manifest } = JSON.parse(files.get(MANIFEST)!.toString("utf8"));
    files.set(MANIFEST, Buffer.from(JSON.stringify(manifest)));
    expect((await checkTemplate(files)).errors).toContainEqual(
      expect.stringMatching(
        /^data\/listings\/_datasource\.yaml: the images field kind needs Spaka 0\.2\.0 or later: add "app": "0\.2\.0"/,
      ),
    );
    files.set(MANIFEST, Buffer.from(JSON.stringify({ ...manifest, app: "0.2.0" })));
    expect((await checkTemplate(files)).errors.filter((e) => /field kind/.test(e))).toEqual([]);
  });
});

describe("a template shown large (Q541, Q544)", () => {
  test("its pages with their pictures: each page, one record's page of each page per record, none without a picture", async () => {
    const dir = scratch();
    const files: Record<string, string> = {
      "pages/index.liquid": "<html><body>Home</body></html>",
      "pages/work.liquid": "<html><body>Work</body></html>",
      "pages/about-us.liquid": "<html><body>About</body></html>",
      "pages/work/[cases].liquid": "<html><body>{{ record.title }}</body></html>",
      "data/cases/_datasource.yaml": "label: Cases\nfields:\n  title: { type: text }\n",
      "data/cases/first.md": "---\ntitle: First case\n---\n",
      "data/cases/second.md": "---\ntitle: Second case\n---\n",
      "pictures/pages/home-desktop.webp": "RIFF",
      "pictures/pages/home-phone.webp": "RIFF",
      "pictures/pages/work-desktop.webp": "RIFF",
      "pictures/pages/work-first-desktop.webp": "RIFF",
      "pictures/pages/work-first-phone.webp": "RIFF",
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(dir, path, ".."), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    expect(shownPages(dir)).toEqual([
      { route: "/", name: "Home", page: "home", desktop: true, phone: true },
      { route: "/work", name: "Work", page: "work", desktop: true, phone: false },
      { route: "/work/first", name: "First case", page: "work-first", desktop: true, phone: true },
    ]);
    expect(pagePicture(dir, "home", "phone")).toBe(`data:image/webp;base64,${Buffer.from("RIFF").toString("base64")}`);
    expect(pagePicture(dir, "work", "phone")).toBeNull();
    expect(pagePicture(dir, "../home", "phone")).toBeNull();
  });
});
