// Spaka's hosting faked for the checks, as get-spaka/hosting's openapi.yaml
// describes it: signing in (the link counts as confirmed at the first poll
// once `confirm` is set), names, and deployments in three steps, Cloudflare's
// side kept as the set of files it already has. The app is pointed at it with
// SPAKA_HOSTING_API.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type FakeHosting = {
  url: string;
  /** The link of the e-mail is confirmed: the next poll gets the session. */
  confirm(): void;
  /** Every request, as "METHOD /path". */
  calls: string[];
  /** The files uploaded, by deployment. */
  uploaded: string[][];
  /** Each finalization: its settings and the files sent with it. */
  finalized: {
    settings: { compatibilityDate: string; runWorkerFirst: string[]; secrets: Record<string, string> };
    files: Record<string, string>;
  }[];
  /** The next finalization fails, as when the hosting does not answer. */
  failNext(): void;
  close(): Promise<void>;
};

const SESSION = "fake-session";
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

export async function fakeHosting({ slow = 0 }: { slow?: number } = {}): Promise<FakeHosting> {
  let confirmed = false;
  let fail = false;
  const calls: string[] = [];
  const uploaded: string[][] = [];
  const finalized: FakeHosting["finalized"] = [];
  const known = new Set<string>();
  const sites = new Set<string>();
  const deployments = new Map<string, { manifest: Record<string, { sha256: string }>; missing: string[][] }>();

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const raw = Buffer.concat(chunks);
    const path = new URL(request.url ?? "/", "http://fake").pathname;
    const method = request.method ?? "GET";
    calls.push(`${method} ${path}`);
    const answer = (status: number, value?: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(value === undefined ? undefined : JSON.stringify(value));
    };
    const form = async () =>
      new Request("http://fake", {
        method: "POST",
        headers: { "content-type": request.headers["content-type"] ?? "" },
        body: raw,
      }).formData();
    const signedIn = request.headers.authorization === `Bearer ${SESSION}`;

    if (method === "POST" && path === "/auth/start")
      return answer(202, { code: "fake-code", expires: new Date(Date.now() + 900_000).toISOString(), interval: 1 });
    if (method === "POST" && path === "/auth/poll")
      return confirmed
        ? answer(200, {
            status: "signed-in",
            session: SESSION,
            email: "maker@example.com",
            expires: "2099-01-01T00:00:00.000Z",
          })
        : answer(202, { status: "waiting", interval: 1 });
    const name = /^\/names\/([^/]+)$/.exec(path)?.[1];
    if (method === "GET" && name) {
      if (name === "taken") return answer(200, { name, status: "taken", suggestions: ["taken-2", "taken-site"] });
      if (sites.has(name)) return answer(200, { name, status: "yours", url: `https://${name}.spaka.app` });
      return answer(200, { name, status: /^[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(name) ? "free" : "invalid" });
    }
    if (!signedIn) return answer(401, { error: { code: "signed-out", message: "Sign in to your Spaka account." } });
    if (method === "GET" && path === "/account")
      return answer(200, {
        account: { id: "a", email: "maker@example.com", created: "2026-11-30" },
        sites: [...sites].map((s) => ({ name: s, url: `https://${s}.spaka.app` })),
      });
    const site = /^\/sites\/([^/]+)$/.exec(path)?.[1];
    if (method === "PUT" && site) {
      sites.add(site);
      return answer(201, { site: { id: site, name: site, url: `https://${site}.spaka.app` } });
    }
    if (method === "POST" && /^\/sites\/[^/]+\/deployments$/.test(path)) {
      const { manifest } = JSON.parse(raw.toString("utf8"));
      const assets = Object.keys(manifest).filter((p) => p.startsWith("public/") && !known.has(manifest[p].sha256));
      const missing: string[][] = [];
      for (let i = 0; i < assets.length; i += 2) missing.push(assets.slice(i, i + 2));
      const id = `d${deployments.size + 1}`;
      deployments.set(id, { manifest, missing });
      uploaded.push([]);
      return answer(201, { id, uploads: missing });
    }
    // Uploads and the switch take a moment, for the checks that look at the steps.
    if (slow && /^\/deployments\//.test(path)) await new Promise((r) => setTimeout(r, slow));
    // A request the app stopped meanwhile (Cancel) does nothing: a real deployment stays unfinished.
    if (response.destroyed) return;
    const upload = /^\/deployments\/(d\d+)\/uploads\/(\d+)$/.exec(path);
    if (method === "POST" && upload) {
      const deployment = deployments.get(upload[1]!)!;
      const files = await form();
      for (const p of deployment.missing[Number(upload[2])]!) {
        const bytes = Buffer.from(await (files.get(p) as File).arrayBuffer());
        if (sha(bytes) !== deployment.manifest[p]!.sha256)
          return answer(422, {
            error: { code: "wrong-file", message: `${p} is not the file of the manifest.`, path: p },
          });
        known.add(deployment.manifest[p]!.sha256);
        uploaded.at(-1)!.push(p);
      }
      return answer(200, { left: 0 });
    }
    const finalize = /^\/deployments\/(d\d+)\/finalize$/.exec(path);
    if (method === "POST" && finalize) {
      if (fail) {
        fail = false;
        return answer(503, { error: { code: "unavailable", message: "Spaka's hosting does not answer." } });
      }
      const files = await form();
      const sent: Record<string, string> = {};
      for (const [key, value] of files.entries())
        if (key !== "deploy") sent[key] = Buffer.from(await (value as File).arrayBuffer()).toString("utf8");
      finalized.push({ settings: JSON.parse(String(files.get("deploy"))), files: sent });
      const siteName = [...sites].at(-1);
      return answer(200, {
        url: `https://${siteName}.spaka.app`,
        deployment: { id: finalize[1], status: "live", finalized: new Date().toISOString() },
      });
    }
    answer(404, { error: { code: "not-found", message: `No ${method} ${path} in Spaka's hosting API.` } });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    confirm: () => {
      confirmed = true;
    },
    calls,
    uploaded,
    finalized,
    failNext: () => {
      fail = true;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
