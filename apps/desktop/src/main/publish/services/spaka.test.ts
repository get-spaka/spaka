import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SiteBundle } from "@spaka/builder";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { manifestPrint } from "./service";
import { type HostingError, readEnv, relativeName, spakaPlace, spakaService, workerSettings } from "./spaka";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "spaka-hosting-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/** A Worker bundle as the Cloudflare builder makes it, in its own folder. */
const bundle = (overrides: Record<string, string> = {}): SiteBundle => {
  const files: Record<string, string> = {
    "public/index.html": "<h1>Swash</h1>",
    "public/styles/site.css": "body{}",
    "public/media/wave.webp": "WEBP",
    "worker.mjs": "export default {}",
    "modules.mjs": "export const modules = {};",
    "site.json": "{}",
    "server/book.mjs": "export const book = 1;",
    "migrations/0001_records.sql": "CREATE TABLE records (id TEXT);",
    "wrangler.jsonc": `// Spaka's Cloudflare export: see README.md.\n${JSON.stringify({
      name: "swash",
      compatibility_date: "2026-11-10",
      assets: { directory: "./public", run_worker_first: ["/_data/*", "/_spaka/*"] },
    })}`,
    ".env": "# The website's management token.\nSPAKA_TOKEN=the-token\n# Secrets\nOPEN_METEO_KEY='a b'\n# MISSING=\n",
    "README.md": "# Putting swash online",
    "package.json": "{}",
    ...overrides,
  };
  const dir = join(root, `bundle-${Math.random().toString(36).slice(2)}`);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const manifest = Object.fromEntries(
    Object.entries(files).map(([p, text]) => [p, { sha256: sha(text), size: text.length, type: "text/plain" }]),
  );
  return { kind: "worker", dir, files: Object.keys(files), manifest, pages: ["/"], fragments: [], warnings: [] };
};

/** Spaka's hosting, faked as its openapi.yaml says, keeping the files Cloudflare would already have. */
function hosting() {
  const known = new Set<string>();
  const calls: string[] = [];
  const finalized: { settings: Record<string, unknown>; files: string[] }[] = [];
  const uploaded: string[] = [];
  let deployments = 0;
  let missing: string[][] = [];
  let manifest: Record<string, { sha256: string }> = {};
  let dns: { owner: string; records: { type: string; name: string; content: string }[] } | undefined;
  const json = (status: number, value: unknown) =>
    new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
  const fake: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    const method = init?.method ?? "GET";
    calls.push(`${method} ${path}`);
    if (new Headers(init?.headers).get("authorization") !== "Bearer the-session")
      return json(401, { error: { code: "signed-out", message: "Sign in to your Spaka account." } });
    if (method === "GET" && path === "/names/swash") return json(200, { name: "swash", status: "free" });
    if (method === "GET" && path === "/names/taken")
      return json(200, { name: "taken", status: "taken", suggestions: ["taken-2"] });
    if (method === "PUT" && path === "/sites/taken")
      return json(409, { error: { code: "taken", message: "taken is taken.", suggestions: ["taken-2"] } });
    if (method === "PUT" && path === "/sites/swash")
      return json(201, { site: { id: "s", name: "swash", url: "https://swash.spaka.page" } });
    if (method === "POST" && path === "/sites/swash/deployments") {
      manifest = JSON.parse(String(init?.body)).manifest;
      const assets = Object.keys(manifest).filter((p) => p.startsWith("public/") && !known.has(manifest[p]!.sha256));
      missing = [];
      for (let i = 0; i < assets.length; i += 2) missing.push(assets.slice(i, i + 2));
      return json(201, { id: `d${++deployments}`, uploads: missing });
    }
    const upload = /^\/deployments\/(d\d+)\/uploads\/(\d+)$/.exec(path);
    if (method === "POST" && upload) {
      const form = init?.body as FormData;
      for (const p of missing[Number(upload[2])]!) {
        const file = form.get(p) as File;
        expect(sha(Buffer.from(await file.arrayBuffer()).toString())).toBe(manifest[p]!.sha256);
        known.add(manifest[p]!.sha256);
        uploaded.push(p);
      }
      return json(200, { left: 0 });
    }
    if (path === "/sites/swash/dns") {
      if (method === "PUT") dns = JSON.parse(String(init?.body));
      return json(200, {
        records: (dns?.records ?? []).map((r) => ({ ...r, fqdn: `${r.name}.swash.spaka.page`, owner: dns!.owner })),
      });
    }
    if (method === "POST" && /^\/deployments\/d\d+\/finalize$/.test(path)) {
      const form = init?.body as FormData;
      finalized.push({
        settings: JSON.parse(String(form.get("deploy"))),
        files: [...form.keys()].filter((k) => k !== "deploy").sort(),
      });
      return json(200, {
        url: "https://swash.spaka.page",
        deployment: { id: "d", status: "live", finalized: "2026-11-30T12:00:00.000Z" },
      });
    }
    return json(404, { error: { code: "not-found", message: `No ${method} ${path}.` } });
  };
  return { fake, calls, finalized, uploaded, dns: () => dns };
}

describe("Spaka's hosting service", () => {
  test("checks a name, then puts the Worker bundle online: files by groups, then the modules, migrations and secrets", async () => {
    const h = hosting();
    const spaka = spakaService({ session: () => "the-session", api: "https://api.spaka.test", fetch: h.fake });
    expect(await spaka.checkName("swash")).toEqual({ name: "swash", status: "free" });
    expect(await spaka.checkName("taken")).toMatchObject({ status: "taken", suggestions: ["taken-2"] });
    expect(spaka.accepts).toEqual(["worker"]);
    expect(await spaka.earlier(spakaPlace("swash"))).toEqual({});

    const progress: string[] = [];
    const first = bundle();
    const deployment = await spaka.deploy(first, spakaPlace("swash"), {
      onProgress: (done, total) => progress.push(`${done}/${total}`),
    });
    expect(deployment).toEqual({
      place: { service: "spaka", id: "swash", url: "https://swash.spaka.page" },
      at: "2026-11-30T12:00:00.000Z",
      manifest: manifestPrint(first.manifest),
    });
    expect(h.calls.slice(2)).toEqual([
      "PUT /sites/swash",
      "POST /sites/swash/deployments",
      "POST /deployments/d1/uploads/0",
      "POST /deployments/d1/uploads/1",
      "POST /deployments/d1/finalize",
    ]);
    expect(progress).toEqual(["0/3", "2/3", "3/3"]);
    expect(h.finalized[0]).toEqual({
      settings: {
        compatibilityDate: "2026-11-10",
        runWorkerFirst: ["/_data/*", "/_spaka/*"],
        secrets: { SPAKA_TOKEN: "the-token", OPEN_METEO_KEY: "a b" },
      },
      // Never the README, package.json, .env or wrangler.jsonc of a folder.
      files: ["migrations/0001_records.sql", "modules.mjs", "server/book.mjs", "site.json", "worker.mjs"],
    });

    // The second time, only the page that changed is sent.
    h.uploaded.length = 0;
    await spaka.deploy(bundle({ "public/index.html": "<h1>Swash, open today</h1>" }), spakaPlace("swash"));
    expect(h.uploaded).toEqual(["public/index.html"]);
  });

  test("the hosting's refusals keep their code; signed out, nothing is sent", async () => {
    const h = hosting();
    const signedOut = spakaService({ session: () => undefined, api: "https://api.spaka.test", fetch: h.fake });
    await expect(signedOut.deploy(bundle(), spakaPlace("swash"))).rejects.toMatchObject({ code: "signed-out" });
    expect(h.calls).toEqual([]);
    const spaka = spakaService({ session: () => "the-session", api: "https://api.spaka.test", fetch: h.fake });
    const error = (await spaka.deploy(bundle(), spakaPlace("taken")).catch((e) => e)) as HostingError;
    expect(error).toMatchObject({ code: "taken", extra: { suggestions: ["taken-2"] } });
    const offline = spakaService({
      session: () => "the-session",
      fetch: async () => {
        throw new TypeError("fetch failed");
      },
    });
    await expect(offline.checkName("swash")).rejects.toMatchObject({ code: "unreachable" });
  });

  test("stopped, it sends nothing more", async () => {
    const h = hosting();
    const spaka = spakaService({ session: () => "the-session", api: "https://api.spaka.test", fetch: h.fake });
    const stop = new AbortController();
    const deploying = spaka.deploy(bundle(), spakaPlace("swash"), {
      signal: stop.signal,
      onProgress: (done) => done > 0 && stop.abort(),
    });
    await expect(deploying).rejects.toThrow();
    expect(h.calls.filter((c) => c.endsWith("/finalize"))).toEqual([]);
  });

  test("a plugin's DNS records go under the website's name, relative to it, the plugin their owner (Q665)", async () => {
    const h = hosting();
    const spaka = spakaService({ session: () => "the-session", api: "https://api.spaka.test", fetch: h.fake });
    const records = await spaka.setDnsRecords("swash", "@get-spaka/email", [
      { type: "TXT", name: "resend._domainkey.swash.spaka.page", content: "p=MIGf" },
      { type: "MX", name: "send.swash.spaka.page.", content: "feedback-smtp.us-east-1.amazonses.com", priority: 10 },
    ]);
    expect(h.dns()).toEqual({
      owner: "@get-spaka/email",
      records: [
        { type: "TXT", name: "resend._domainkey", content: "p=MIGf" },
        { type: "MX", name: "send", content: "feedback-smtp.us-east-1.amazonses.com", priority: 10 },
      ],
    });
    expect(records[1]).toEqual({
      type: "MX",
      name: "send.swash.spaka.page",
      content: "feedback-smtp.us-east-1.amazonses.com",
      priority: 10,
      relative: "send",
      owner: "@get-spaka/email",
    });
    expect(await spaka.dnsRecords("swash")).toEqual(records);
    // Never at the website's name itself, nor outside it: nothing is sent.
    for (const name of ["swash.spaka.page", "other.spaka.page", "send.other.spaka.page"])
      await expect(
        spaka.setDnsRecords("swash", "@get-spaka/email", [{ type: "TXT", name, content: "x" }]),
      ).rejects.toMatchObject({ code: "record-not-under-site" });
    expect(h.calls.filter((c) => c.startsWith("PUT"))).toHaveLength(1);
    expect(relativeName("_dmarc.Swash.spaka.page", "swash")).toBe("_dmarc");
  });

  test("reads the .env and the wrangler.jsonc the builder writes", () => {
    expect(readEnv("# c\nA=1\nB='x y'\nC=\"q\"\n# D=\nE=\n")).toEqual({ A: "1", B: "x y", C: "q" });
    expect(workerSettings('// comment\n{"compatibility_date":"2026-11-10"}')).toEqual({
      compatibilityDate: "2026-11-10",
      runWorkerFirst: [],
    });
    expect(spakaPlace("bakery")).toEqual({ service: "spaka", id: "bakery", url: "https://bakery.spaka.page" });
  });
});
