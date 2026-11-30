// Spaka's own hosting (Q571, Q578; ADR 0018): a website's Worker bundle, made
// by the Cloudflare builder, put online at <name>.spaka.app through the API of
// get-spaka/hosting (its openapi.yaml). The name is checked and reserved for
// the maker's Spaka account; the bundle goes in three steps: its manifest,
// which the hosting answers with the files Cloudflare does not have yet, in
// groups; the upload of each group; and the finalization, with the Worker's
// modules, the migrations and the secrets. A file Cloudflare already has, from
// an earlier deployment, is not sent again.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SiteBundle } from "@spaka/builder";
import type { SpakaNameCheck } from "../../../shared/ipc";
import { HOSTING_API } from "../spaka-account";
import { type HostingService, manifestPrint, type Place } from "./service";

/** What the hosting says of a name (GET /names/:name). */
export type NameCheck = SpakaNameCheck;

/** Why the hosting did not do what was asked, by its code: "taken", "signed-out", "file-too-large"… */
export class HostingError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export type SpakaServiceDeps = {
  /** The session of the maker's Spaka account, if they are signed in. */
  session: () => string | undefined;
  api?: string;
  fetch?: typeof fetch;
};

/** The place of a website at Spaka's hosting: its name. */
export function spakaPlace(name: string, domain = "spaka.app"): Place {
  return { service: "spaka", id: name, url: `https://${name}.${domain}` };
}

/** The values of a .env as the builders write it (KEY=value, the value maybe quoted). */
export function readEnv(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][\w]*)\s*=(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2]!.trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    if (value) values[match[1]!] = value;
  }
  return values;
}

/** What the Worker's wrangler.jsonc says the hosting needs: its date, and the paths it answers before the files. */
export function workerSettings(config: string): { compatibilityDate: string; runWorkerFirst: string[] } {
  const json = JSON.parse(config.replace(/^\s*\/\/.*$/gm, "")) as {
    compatibility_date?: string;
    assets?: { run_worker_first?: string[] | boolean };
  };
  if (!json.compatibility_date) throw new Error("The Worker's wrangler.jsonc has no compatibility date.");
  const first = json.assets?.run_worker_first;
  return { compatibilityDate: json.compatibility_date, runWorkerFirst: Array.isArray(first) ? first : [] };
}

export function spakaService(deps: SpakaServiceDeps): HostingService & {
  checkName(name: string): Promise<NameCheck>;
} {
  const api = (deps.api ?? HOSTING_API).replace(/\/$/, "");

  const call = async <T>(method: string, path: string, body?: object | FormData, signal?: AbortSignal) => {
    const session = deps.session();
    let response: Response;
    try {
      response = await (deps.fetch ?? fetch)(`${api}${path}`, {
        method,
        headers: {
          ...(session ? { authorization: `Bearer ${session}` } : {}),
          ...(body && !(body instanceof FormData) ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
        signal: signal ?? AbortSignal.timeout(60_000),
      });
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      throw new HostingError("unreachable", "Spaka's hosting does not answer. Check the internet connection.");
    }
    const json = (await response.json().catch(() => undefined)) as
      | (T & { error?: { code?: string; message?: string } & Record<string, unknown> })
      | undefined;
    if (response.ok && json) return json as T;
    const { code = "failed", message = `Spaka's hosting answered ${response.status}.`, ...extra } = json?.error ?? {};
    throw new HostingError(code, message, extra);
  };

  return {
    id: "spaka",
    accepts: ["worker"],
    checkName: (name) => call<NameCheck>("GET", `/names/${encodeURIComponent(name)}`),
    // Spaka's hosting keeps the database and the secrets: nothing is carried from one bundle to the next.
    async earlier() {
      return {};
    },
    async deploy(bundle: SiteBundle, place, io) {
      if (!deps.session()) throw new HostingError("signed-out", "Sign in to your Spaka account.");
      const signal = io?.signal;
      const name = encodeURIComponent(place.id);
      const read = (path: string) => readFileSync(join(bundle.dir, path));
      const { site } = await call<{ site: { url: string } }>("PUT", `/sites/${name}`, undefined, signal);
      const started = await call<{ id: string; uploads: string[][] }>(
        "POST",
        `/sites/${name}/deployments`,
        { manifest: bundle.manifest },
        signal,
      );
      const total = started.uploads.reduce((n, group) => n + group.length, 0);
      let done = 0;
      io?.onProgress?.(0, total);
      for (const [index, group] of started.uploads.entries()) {
        signal?.throwIfAborted();
        if (!group.length) continue;
        const form = new FormData();
        for (const path of group)
          form.append(path, new Blob([read(path)], { type: bundle.manifest[path]?.type }), path);
        await call("POST", `/deployments/${started.id}/uploads/${index}`, form, signal);
        done += group.length;
        io?.onProgress?.(done, total);
      }
      signal?.throwIfAborted();
      // The Worker's modules and the migrations go with the settings; the hosting sends no other file of the folder.
      const form = new FormData();
      const env = bundle.files.includes(".env") ? readEnv(read(".env").toString("utf8")) : {};
      form.append(
        "deploy",
        JSON.stringify({ ...workerSettings(read("wrangler.jsonc").toString("utf8")), secrets: env }),
      );
      for (const path of bundle.files)
        if (/^(worker\.mjs|modules\.mjs|site\.json|server\/.+\.m?js|migrations\/[^/]+\.sql)$/.test(path))
          form.append(path, new Blob([read(path)]), path);
      const finished = await call<{ url: string; deployment: { finalized: string } }>(
        "POST",
        `/deployments/${started.id}/finalize`,
        form,
        signal,
      );
      return {
        place: { ...place, url: finished.url ?? site.url },
        at: finished.deployment.finalized,
        manifest: manifestPrint(bundle.manifest),
      };
    },
  };
}
