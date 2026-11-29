// Spaka's templates published one by one to templates.spaka.app (Q560, ADR
// 0016): what a publish sends from the templates' main branch and the
// published catalogue, in what order, and what it refuses.
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  type Bucket,
  CATALOGUE_CACHE,
  CHANGELOG,
  IMMUTABLE,
  PUBLISHED_FORMAT,
  type PublishedCatalogue,
  parsePublished,
  planPublish,
  publish,
} from "./publish";
import { publishMain } from "./publish-main";
import { r2Bucket } from "./publish-r2";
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
  change(manifest);
  writeFileSync(file, JSON.stringify(manifest, null, 2));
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
describe("publishing the templates", { timeout: 60_000 }, () => {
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

  test("the .zip holds the pictures of its pages, never its cover, hover or history", async () => {
    const root = checkout();
    writeFileSync(join(root, "reel", CHANGELOG), "## 1.0.0\n\nFirst published.\n");
    const plan = await planPublish(root, NONE, OFFLINE);
    const reel = plan.versions.find((v) => v.entry.id === "reel")!;
    const paths = [...readZip(reel.files[0]!.bytes).keys()];
    expect(paths).toContain("template.json");
    expect(paths.some((p) => p.startsWith("pictures/pages/"))).toBe(true);
    expect(paths.filter((p) => p.startsWith("pictures/") && !p.startsWith("pictures/pages/"))).toEqual([]);
    expect(paths).not.toContain(CHANGELOG);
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
