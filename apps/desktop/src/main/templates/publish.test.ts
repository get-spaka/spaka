// Spaka's templates published one by one to templates.spaka.app (Q560, ADR
// 0016): what a publish sends from the templates' main branch and the
// published catalogue, in what order, and what it refuses.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { slow } from "../test-wait";
import { changelogProblems, checkTemplate } from "./check";
import {
  type Bucket,
  CATALOGUE_CACHE,
  CHANGELOG,
  changesetTemplates,
  IMMUTABLE,
  PUBLISHED_FORMAT,
  type PublishedCatalogue,
  parsePublished,
  planFromRelease,
  planPublish,
  publish,
  releaseFieldsAlone,
  touchedTemplates,
  versionProblems,
} from "./publish";
import { publishMain } from "./publish-main";
import { r2Bucket } from "./publish-r2";
import { readTemplateFolder, TESTS } from "./reader";
import { readZip } from "./zip";

const BUILT_IN = join(import.meta.dirname, "../../../templates");
const scratch = () => mkdtempSync(join(tmpdir(), "spaka-publish-"));
const NONE: PublishedCatalogue = { format: PUBLISHED_FORMAT, templates: [] };

/** Its packages' online check (check-packages.ts), as if npm and OSV found nothing to say. */
const OFFLINE = { packages: async () => [] };

/** A checkout of the templates' main branch with Beacon and Reel. */
function checkout(): string {
  const root = scratch();
  for (const id of ["beacon", "reel"]) cpSync(join(BUILT_IN, id), join(root, id), { recursive: true });
  return root;
}

/** A template's manifest changed in the checkout. */
function bump(root: string, id: string, change: (manifest: Record<string, unknown>) => void) {
  const file = join(root, id, "template.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const before = manifest.version;
  change(manifest);
  writeFileSync(file, JSON.stringify(manifest, null, 2));
  // A new version has its entry in CHANGELOG.md, as the checks ask (Q560), and is in package.json too (Q758).
  if (manifest.version !== before) {
    const packageFile = join(root, id, "package.json");
    const json = existsSync(packageFile) ? JSON.parse(readFileSync(packageFile, "utf8")) : undefined;
    if (json && "version" in json) writeFileSync(packageFile, JSON.stringify({ ...json, version: manifest.version }));
    const changelog = join(root, id, CHANGELOG);
    // Its entry above the newest one, under the title.
    writeFileSync(
      changelog,
      readFileSync(changelog, "utf8").replace(/^## /m, `## ${manifest.version}\n\n- fix: a test's change.\n\n## `),
    );
  }
}

/** A bucket that refuses to overwrite with `once`, as R2 does with If-None-Match: *; and the order things came in. */
function memoryBucket() {
  const files = new Map<string, { bytes: Buffer; type: string; cache: string }>();
  const order: string[] = [];
  const bucket: Bucket = {
    async put(path, bytes, { type, cache, once }) {
      if (once && files.has(path)) return "exists";
      files.set(path, { bytes, type, cache });
      order.push(path);
      return "put";
    },
    async get(path) {
      return files.get(path)?.bytes;
    },
  };
  const catalogue = () => {
    const file = files.get("catalogue.json");
    return file ? parsePublished(file.bytes.toString("utf8")) : undefined;
  };
  return { bucket, files, order, catalogue };
}

// A publish checks and zips whole templates: longer than a test's usual time on a slow runner.
describe("publishing the templates", { timeout: slow(60_000) }, () => {
  test("from no catalogue: each template's files in its version's folder, then the catalogue, last", async () => {
    const root = checkout();
    const plan = await planPublish(root, NONE, OFFLINE);
    expect(plan.versions.map((v) => v.entry.id)).toEqual(["beacon", "reel"]);
    const { bucket, files, order, catalogue } = memoryBucket();
    await publish(plan, bucket);
    expect(order.at(-1)).toBe("catalogue.json");
    const reel = plan.catalogue.templates.find((t) => t.id === "reel")!;
    const folder = `templates/reel/${reel.version}`;
    expect(reel.zip.path).toBe(`${folder}/template.zip`);
    expect(reel.cover).toBe(`${folder}/cover.webp`);
    expect(reel.hover).toBe(`${folder}/hover.webp`);
    const zip = files.get(reel.zip.path)!;
    expect(reel.zip.sha256).toBe(createHash("sha256").update(zip.bytes).digest("hex"));
    expect(reel.zip.size).toBe(zip.bytes.length);
    expect(zip).toMatchObject({ type: "application/zip", cache: IMMUTABLE });
    expect(files.get(reel.cover!)).toMatchObject({ type: "image/webp", cache: IMMUTABLE });
    expect(files.get("catalogue.json")).toMatchObject({
      type: "application/json; charset=utf-8",
      cache: CATALOGUE_CACHE,
    });
    expect(catalogue()).toEqual(plan.catalogue);
  });

  test("the catalogue it wrote has everything: nothing to publish, nothing sent", async () => {
    const root = checkout();
    const { bucket, order, catalogue } = memoryBucket();
    await publish(await planPublish(root, NONE, OFFLINE), bucket);
    const sent = order.length;
    const again = await planPublish(root, catalogue()!, OFFLINE);
    expect(again).toMatchObject({ versions: [], removed: [], changed: false });
    await publish(again, bucket);
    expect(order.length).toBe(sent);
  });

  test("a template's new version is sent alone, and the catalogue keeps its earlier one, newest first", async () => {
    const root = checkout();
    const { bucket, order, catalogue } = memoryBucket();
    await publish(await planPublish(root, NONE, OFFLINE), bucket);
    const before = catalogue()!;
    const old = before.templates.find((t) => t.id === "beacon")!.version;
    bump(root, "beacon", (m) => {
      m.version = "9.0.0";
    });
    order.length = 0;
    const plan = await planPublish(root, before, OFFLINE);
    expect(plan.versions.map((v) => `${v.entry.id}@${v.entry.version}`)).toEqual(["beacon@9.0.0"]);
    await publish(plan, bucket);
    expect(order).toEqual([
      "templates/beacon/9.0.0/template.zip",
      "templates/beacon/9.0.0/cover.webp",
      "templates/beacon/9.0.0/hover.webp",
      "catalogue.json",
    ]);
    expect(catalogue()!.templates.map((t) => `${t.id}@${t.version}`)).toEqual([
      "beacon@9.0.0",
      `beacon@${old}`,
      `reel@${before.templates.find((t) => t.id === "reel")!.version}`,
    ]);
  });

  test("a template whose folder left main leaves the catalogue; its files stay", async () => {
    const root = checkout();
    const { bucket, files, catalogue } = memoryBucket();
    await publish(await planPublish(root, NONE, OFFLINE), bucket);
    const reel = catalogue()!.templates.find((t) => t.id === "reel")!;
    rmSync(join(root, "reel"), { recursive: true });
    const plan = await planPublish(root, catalogue()!, OFFLINE);
    expect(plan).toMatchObject({ versions: [], removed: ["reel"], changed: true });
    await publish(plan, bucket);
    expect(catalogue()!.templates.map((t) => t.id)).toEqual(["beacon"]);
    expect(files.has(reel.zip.path)).toBe(true);
  });

  test("a publish taken up again passes over the files already sent; other bytes there stop it before the catalogue", async () => {
    const root = checkout();
    const { bucket, files } = memoryBucket();
    const plan = await planPublish(root, NONE, OFFLINE);
    // The files sent, but not the catalogue: the run stopped there.
    for (const { files: sent } of plan.versions)
      for (const f of sent) await bucket.put(f.path, f.bytes, { type: f.type, cache: IMMUTABLE, once: true });
    const already: string[] = [];
    await publish(plan, bucket, (path, how) => how === "already there" && already.push(path));
    expect(already).toHaveLength(plan.versions.flatMap((v) => v.files).length);
    expect(files.has("catalogue.json")).toBe(true);

    const other = memoryBucket();
    const zip = plan.versions[0]!.entry.zip.path;
    await other.bucket.put(zip, Buffer.from("another build"), {
      type: "application/zip",
      cache: IMMUTABLE,
      once: true,
    });
    await expect(publish(plan, other.bucket)).rejects.toThrow(/already published with other bytes/);
    expect(other.files.has("catalogue.json")).toBe(false);
  });

  test("a template with an error stops it all: nothing to send", async () => {
    const root = checkout();
    bump(root, "reel", (m) => {
      m.description = "Too short";
    });
    await expect(planPublish(root, NONE, OFFLINE)).rejects.toThrow(/These templates are not ready:[\s\S]*reel/);
  });

  test("a template whose packages npm or OSV refuse stops it all (Q546)", async () => {
    const root = checkout();
    const refused = { packages: async () => ["motion 12.0.0 has a known vulnerability"] };
    await expect(planPublish(root, NONE, refused)).rejects.toThrow(/known vulnerability/);
  });

  test("the .zip holds the pictures of its pages, never its cover, hover, history or tests", async () => {
    const root = checkout();
    mkdirSync(join(root, "reel", TESTS));
    writeFileSync(join(root, "reel", TESTS, "work.test.ts"), "import { test } from 'vitest';\n");
    const plan = await planPublish(root, NONE, OFFLINE);
    const reel = plan.versions.find((v) => v.entry.id === "reel")!;
    const paths = [...readZip(reel.files[0]!.bytes).keys()];
    expect(paths).toContain("template.json");
    expect(paths.some((p) => p.startsWith("pictures/pages/"))).toBe(true);
    expect(paths.filter((p) => p.startsWith("pictures/") && !p.startsWith("pictures/pages/"))).toEqual([]);
    expect(paths).not.toContain(CHANGELOG);
    expect(paths.filter((p) => p.startsWith(`${TESTS}/`))).toEqual([]);
  });

  test("built twice from the same sources, the same bytes: a publish taken up again finds them alike", async () => {
    const root = checkout();
    const [a, b] = [await planPublish(root, NONE, OFFLINE), await planPublish(root, NONE, OFFLINE)];
    expect(b.versions.map((v) => v.entry.zip.sha256)).toEqual(a.versions.map((v) => v.entry.zip.sha256));
  });

  test("a catalogue of another format, or an entry whose files are outside its version's folder, is not read", () => {
    const entry = {
      id: "reel",
      version: "1.0.0",
      name: "Reel",
      description: "A creative studio's site, its work scrolling sideways.",
      category: "portfolio",
      author: { name: "Spaka" },
      licence: "MIT",
      zip: { path: "templates/reel/1.0.0/template.zip", sha256: "a".repeat(64), size: 10 },
      cover: "templates/reel/1.0.0/cover.webp",
    };
    expect(parsePublished(JSON.stringify({ format: 1, release: "v17", templates: [entry] }))).toBeUndefined();
    const read = (e: object) => parsePublished(JSON.stringify({ format: 2, templates: [e] }))!.templates;
    expect(read(entry)).toHaveLength(1);
    expect(read({ ...entry, zip: { ...entry.zip, path: "templates/reel/0.9.0/template.zip" } })).toEqual([]);
    expect(read({ ...entry, zip: { ...entry.zip, path: "../../elsewhere.zip" } })).toEqual([]);
    expect(read({ ...entry, cover: "https://elsewhere.example/cover.webp" })[0]!.cover).toBeUndefined();
  });
});

describe("the R2 bucket", () => {
  const access = { account: "acc0unt", keyId: "KEYID", secret: "the-secret-never-shown", bucket: "spaka-templates" };

  test("sends a version's file signed, only if nothing is there; R2's 412 says it exists", async () => {
    const asked: Request[] = [];
    let status = 200;
    const bucket = r2Bucket(access, (async (request: Request) => {
      asked.push(request);
      return new Response(null, { status });
    }) as typeof fetch);
    expect(
      await bucket.put("templates/reel/1.0.0/template.zip", Buffer.from("zip"), {
        type: "application/zip",
        cache: IMMUTABLE,
        once: true,
      }),
    ).toBe("put");
    const [put] = asked;
    expect(put!.method).toBe("PUT");
    expect(put!.url).toBe("https://acc0unt.r2.cloudflarestorage.com/spaka-templates/templates/reel/1.0.0/template.zip");
    expect(put!.headers.get("if-none-match")).toBe("*");
    expect(put!.headers.get("cache-control")).toBe(IMMUTABLE);
    expect(put!.headers.get("authorization")).toMatch(
      /^AWS4-HMAC-SHA256 Credential=KEYID\/\d{8}\/auto\/s3\/aws4_request/,
    );
    status = 412;
    expect(
      await bucket.put("templates/reel/1.0.0/template.zip", Buffer.from("zip"), {
        type: "application/zip",
        cache: IMMUTABLE,
        once: true,
      }),
    ).toBe("exists");
    await bucket
      .put("catalogue.json", Buffer.from("{}"), { type: "application/json", cache: CATALOGUE_CACHE, once: false })
      .catch(() => {});
    expect(asked.at(-1)!.headers.get("if-none-match")).toBeNull();
  });

  test("a file the bucket lock keeps (409 ObjectLockedByBucketPolicy) exists too; any other 409 is an error", async () => {
    let answer = "<Error><Code>ObjectLockedByBucketPolicy</Code></Error>";
    const bucket = r2Bucket(access, (async () => new Response(answer, { status: 409 })) as unknown as typeof fetch);
    const zip = { type: "application/zip", cache: IMMUTABLE, once: true };
    expect(await bucket.put("templates/reel/1.0.0/template.zip", Buffer.from("zip"), zip)).toBe("exists");
    answer = "<Error><Code>BucketNotEmpty</Code></Error>";
    await expect(bucket.put("templates/reel/1.0.0/template.zip", Buffer.from("zip"), zip)).rejects.toThrow(
      /HTTP 409 BucketNotEmpty/,
    );
  });

  test("R2's own failures (5xx, no answer) are tried again three times, then said", async () => {
    const waited: number[] = [];
    const answers: (number | "down")[] = [500, "down", 200];
    const bucket = r2Bucket(
      access,
      (async () => {
        const next = answers.shift() ?? 503;
        if (next === "down") throw new TypeError("fetch failed");
        return new Response("<Error><Code>InternalError</Code></Error>", { status: next });
      }) as unknown as typeof fetch,
      async (ms) => {
        waited.push(ms);
      },
    );
    const file = { type: "image/webp", cache: IMMUTABLE, once: true };
    expect(await bucket.put("templates/reel/1.0.0/hover.webp", Buffer.from("webp"), file)).toBe("put");
    expect(waited).toEqual([1000, 3000]);
    await expect(bucket.put("templates/reel/1.0.0/hover.webp", Buffer.from("webp"), file)).rejects.toThrow(
      /R2 refused templates\/reel\/1\.0\.0\/hover\.webp: HTTP 503 InternalError/,
    );
    expect(waited).toEqual([1000, 3000, 1000, 3000, 9000]);
  });

  test("an error says R2's code, never the token", async () => {
    const bucket = r2Bucket(
      access,
      (async () =>
        new Response("<Error><Code>AccessDenied</Code></Error>", { status: 403 })) as unknown as typeof fetch,
    );
    const error = await bucket.get("catalogue.json").catch((e: Error) => e);
    expect(String(error)).toMatch(/HTTP 403 AccessDenied/);
    expect(String(error)).not.toMatch(/the-secret-never-shown|KEYID/);
  });
});

describe("the publish script", () => {
  test("to R2 it needs the CI's four variables, and never --offline", async () => {
    const root = checkout();
    const errors: string[] = [];
    const error = console.error;
    console.error = (message: string) => errors.push(message);
    try {
      expect(await publishMain([root, "--r2", "--empty"], {})).toBe(1);
      expect(errors.at(-1)).toMatch(/R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET/);
      expect(await publishMain([root, "--r2", "--offline"], {})).toBe(2);
      expect(await publishMain([root], {})).toBe(2);
    } finally {
      console.error = error;
    }
  });
});

describe("a template's CHANGELOG.md (Q560, Q561)", () => {
  const ok =
    "# Reel\n\nIntro.\n\n## 1.2.0\n\n- feat: a new hero.\n- fix(menu): the prices line up\n  at phone width.\n\n## 1.1.0\n\n- feat: first on packages.\n";
  test("an entry for template.json's version, first, each with what it changes", () => {
    expect(changelogProblems(ok, "1.2.0")).toEqual([]);
    expect(changelogProblems(undefined, "1.2.0")).toEqual([expect.stringMatching(/CHANGELOG\.md is missing/)]);
    expect(changelogProblems("# Reel\n", "1.2.0")).toEqual([expect.stringMatching(/has no entry/)]);
    expect(changelogProblems(ok, "1.3.0")).toEqual([expect.stringMatching(/has no entry for 1\.3\.0/)]);
    expect(changelogProblems(ok, "1.1.0")).toEqual([expect.stringMatching(/the entry for 1\.1\.0.*comes first/)]);
    expect(changelogProblems("## 1.2.0\n\n## 1.1.0\n\n- fix: x\n", "1.2.0")).toEqual([
      expect.stringMatching(/1\.2\.0 says nothing/),
    ]);
    expect(changelogProblems("## next\n\n- fix: x\n## 1.2.0\n\n- fix: y\n", "1.2.0")).toEqual([
      expect.stringMatching(/"## next" is not a version/),
      expect.stringMatching(/comes first/),
    ]);
  });

  test("each line a change, its type one of Conventional Commits', a line indented under it continuing it", () => {
    for (const line of [
      "- feat: x",
      "- fix: x",
      "- style: x",
      "- refactor!: x",
      "- perf: x",
      "- docs: x",
      "- chore(deps): x",
    ])
      expect(changelogProblems(`## 1.2.0\n\n${line}\n`, "1.2.0")).toEqual([]);
    for (const line of [
      "New hero.",
      "- New hero.",
      "- fixed: x",
      "- Fix: x",
      "- fix:x",
      "- fix: ",
      "* fix: x",
      "  - fix: x",
    ])
      expect(changelogProblems(`## 1.2.0\n\n${line}\n`, "1.2.0"), line).toEqual([
        expect.stringMatching(
          /is not a line "- <type>: what changes", the type one of feat, fix, style, refactor, perf, docs, chore \(Q561\)/,
        ),
      ]);
    // An older entry is held to it too.
    expect(changelogProblems("## 1.2.0\n\n- feat: x\n\n## 1.1.0\n\nFirst.\n", "1.2.0")).toEqual([
      expect.stringMatching(/1\.1\.0: "First\." is not a line/),
    ]);
  });

  test("as Changesets writes it: the package's name, then each entry's lines under its kind of change (Q758)", () => {
    const written =
      "# @spaka-templates/reel\n\n## 1.2.0\n\n### Minor Changes\n\n- feat: a gallery\n\n### Patch Changes\n\n- fix(menu): x\n  on phones\n\n## 1.1.0\n\n- fix: y\n";
    expect(changelogProblems(written, "1.2.0")).toEqual([]);
    expect(changelogProblems("## 1.2.0\n\n### Patch Changes\n", "1.2.0")).toEqual([
      expect.stringMatching(/the entry for 1\.2\.0 says nothing/),
    ]);
  });

  test(
    "required of a finished template, and never a warning of what it holds",
    async () => {
      const root = checkout();
      const files = readTemplateFolder(join(root, "reel"));
      const version = JSON.parse(files.get("template.json")!.toString("utf8")).version;
      const { errors, warnings } = await checkTemplate(files, { finished: true });
      expect(errors).toEqual([]);
      expect(warnings.join("\n")).not.toMatch(/CHANGELOG/);
      files.delete(CHANGELOG);
      expect((await checkTemplate(files, { finished: true })).errors).toContainEqual(
        expect.stringMatching(new RegExp(`CHANGELOG\\.md is missing: add "## ${version.replace(/\./g, "\\.")}"`)),
      );
      // An imported template need not have one.
      expect((await checkTemplate(files)).errors.join("\n")).not.toMatch(/CHANGELOG/);
    },
    slow(60_000),
  );
});

describe("a pull request's check (Q560)", () => {
  const published: PublishedCatalogue = {
    format: PUBLISHED_FORMAT,
    templates: [
      {
        id: "reel",
        version: "1.1.0",
        name: "Reel",
        description: "A creative studio's site, its work scrolling sideways.",
        category: "portfolio",
        tags: [],
        author: { name: "Spaka" },
        licence: "MIT",
        zip: { path: "templates/reel/1.1.0/template.zip", sha256: "a".repeat(64), size: 1 },
      },
    ],
  };

  test("the templates a change touches, by folder, their CHANGELOG.md and tests aside", () => {
    expect(
      touchedTemplates([
        "reel/pages/index.liquid",
        "reel/CHANGELOG.md",
        "aspect/CHANGELOG.md",
        "aspect/tests/booking.test.ts",
        "README.md",
        "beacon/template.json",
      ]),
    ).toEqual(["beacon", "reel"]);
  });

  test("files changed without a new version, a version gone back or already published: refused", () => {
    expect(versionProblems("reel", "1.2.0", "1.1.0", published)).toEqual([]);
    expect(versionProblems("aspect", "1.0.0", undefined, published)).toEqual([]);
    expect(versionProblems("reel", "1.1.0", "1.1.0", published)).toEqual([expect.stringMatching(/already published/)]);
    expect(versionProblems("aspect", "1.0.0", "1.0.0", published)).toEqual([
      expect.stringMatching(/files changed but its version did not/),
    ]);
    expect(versionProblems("aspect", "0.9.0", "1.0.0", published)).toEqual([expect.stringMatching(/goes back/)]);
  });

  test("a package.json that gains its name, version and private alone changes nothing of the template (Q758)", () => {
    const deps = { type: "module", dependencies: { motion: "14.9.0" } };
    const before = JSON.stringify({ private: true, ...deps });
    expect(
      releaseFieldsAlone(
        before,
        JSON.stringify({ name: "@spaka-templates/reel", version: "1.1.0", private: true, ...deps }),
      ),
    ).toBe(true);
    expect(
      releaseFieldsAlone(
        undefined,
        JSON.stringify({ name: "@spaka-templates/ruled", version: "1.0.0", private: true }),
      ),
    ).toBe(true);
    expect(
      releaseFieldsAlone(before, JSON.stringify({ private: true, ...deps, dependencies: { motion: "14.9.1" } })),
    ).toBe(false);
    expect(releaseFieldsAlone(undefined, before)).toBe(false);
    expect(releaseFieldsAlone(before, "{")).toBe(false);
  });

  test("a changeset that names the template stands for its next version, which the release gives it (Q758)", () => {
    expect(versionProblems("reel", "1.1.0", "1.1.0", published, true)).toEqual([]);
    expect(versionProblems("aspect", "1.0.0", "1.0.0", published, true)).toEqual([]);
    // A version changed by hand is still held to the rules.
    expect(versionProblems("aspect", "0.9.0", "1.0.0", published, true)).toEqual([expect.stringMatching(/goes back/)]);
    expect(
      changesetTemplates([
        "---\n\"@spaka-templates/reel\": patch\n'@spaka-templates/aspect': minor\n---\n\nfix: the prices line up\n",
        "---\n---\n",
        '---\n"@spaka/desktop": patch\n---\n\n"@spaka-templates/beacon": no\n',
      ]),
    ).toEqual(new Set(["reel", "aspect"]));
  });
});

describe("the first publish, from release v17", () => {
  const zip = Buffer.from("reel's zip");
  const sum = createHash("sha256").update(zip).digest("hex");
  const manifest = {
    name: "Reel",
    description: "A creative studio's site, its work scrolling sideways.",
    category: "portfolio" as const,
    tags: [],
    author: { name: "Spaka" },
    licence: "MIT",
  };
  const release = {
    format: 1 as const,
    release: "v17",
    templates: [
      {
        ...manifest,
        id: "reel",
        version: "1.2.0",
        app: "0.2.0",
        zip: { file: "reel-1.2.0.zip", sha256: sum, size: zip.length },
        cover: "reel-1.2.0-cover.webp",
      },
    ],
    earlier: [
      {
        ...manifest,
        id: "reel",
        version: "1.1.2",
        release: "v16",
        zip: { file: "reel-1.1.2.zip", sha256: sum, size: zip.length },
      },
    ],
  };
  const files: Record<string, Buffer> = {
    "https://r.example/releases/download/v17/reel-1.2.0.zip": zip,
    "https://r.example/releases/download/v17/reel-1.2.0-cover.webp": Buffer.from("cover"),
    "https://r.example/releases/download/v16/reel-1.1.2.zip": zip,
  };
  const get = async (url: string) => {
    const bytes = files[url];
    if (!bytes) throw new Error(`${url}: HTTP 404`);
    return bytes;
  };

  test("each version from the release that holds it, in its own folder, unbuilt", async () => {
    const plan = await planFromRelease(release, "https://r.example/releases", NONE, get);
    expect(plan.versions.map((v) => v.files.map((f) => f.path))).toEqual([
      ["templates/reel/1.2.0/template.zip", "templates/reel/1.2.0/cover.webp"],
      ["templates/reel/1.1.2/template.zip"],
    ]);
    expect(plan.catalogue.templates.map((t) => `${t.version} ${t.app ?? "any app"}`)).toEqual([
      "1.2.0 0.2.0",
      "1.1.2 any app",
    ]);
    expect(plan.catalogue.templates[0]).not.toHaveProperty("release");
    const { bucket, catalogue } = memoryBucket();
    await publish(plan, bucket);
    expect(await planFromRelease(release, "https://r.example/releases", catalogue()!, get)).toMatchObject({
      changed: false,
    });
  });

  test("a .zip that is not the one its catalogue names stops it before anything is sent", async () => {
    const broken = {
      ...release,
      earlier: [{ ...release.earlier[0]!, zip: { ...release.earlier[0]!.zip, sha256: "b".repeat(64) } }],
    };
    await expect(planFromRelease(broken, "https://r.example/releases", NONE, get)).rejects.toThrow(
      /not the file its catalogue names/,
    );
  });
});

describe("the publish script, to R2", () => {
  const env = { R2_ACCOUNT_ID: "a", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s", R2_BUCKET: "b" };
  test("reads the catalogue from the bucket itself, and refuses to publish when the bucket has none", async () => {
    const root = checkout();
    const asked: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (input: Request | string) => {
      const url = typeof input === "string" ? input : input.url;
      asked.push(url);
      return new Response(null, { status: 404 });
    }) as typeof fetch;
    const errors: string[] = [];
    const error = console.error;
    console.error = (m: string) => errors.push(m);
    try {
      expect(await publishMain([root, "--r2"], env)).toBe(1);
    } finally {
      globalThis.fetch = real;
      console.error = error;
    }
    expect(asked).toEqual(["https://a.r2.cloudflarestorage.com/b/catalogue.json"]);
    expect(errors.at(-1)).toMatch(/holds no catalogue\.json: take up a release first/);
  });
});
