// The bucket of templates.spaka.app (Q560): Cloudflare R2 through its S3 API,
// each request signed by aws4fetch with a token that writes to that bucket
// alone, given by the CI of get-spaka/templates as its secrets. The token's
// values are never written anywhere, nor in an error.
import { AwsClient } from "aws4fetch";
import type { Bucket } from "./publish";

export type R2Access = { account: string; keyId: string; secret: string; bucket: string };

/** R2's access from the CI's variables; what is missing, named. */
export function r2AccessFrom(env: NodeJS.ProcessEnv): R2Access | { missing: string[] } {
  const names = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;
  const missing = names.filter((name) => !env[name]);
  if (missing.length) return { missing };
  return {
    account: env.R2_ACCOUNT_ID!,
    keyId: env.R2_ACCESS_KEY_ID!,
    secret: env.R2_SECRET_ACCESS_KEY!,
    bucket: env.R2_BUCKET!,
  };
}

/** Each wait before trying a request again that R2 failed (a 5xx, or no answer). */
const RETRIES = [1_000, 3_000, 9_000];

export function r2Bucket(
  access: R2Access,
  fetcher: typeof fetch = fetch,
  wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
): Bucket {
  const client = new AwsClient({
    accessKeyId: access.keyId,
    secretAccessKey: access.secret,
    service: "s3",
    region: "auto",
  });
  const base = `https://${access.account}.r2.cloudflarestorage.com/${encodeURIComponent(access.bucket)}`;
  const url = (path: string) => `${base}/${path.split("/").map(encodeURIComponent).join("/")}`;
  /** A request, signed afresh each time; tried again while R2 fails on its side. */
  const send = async (path: string, init: RequestInit): Promise<Response> => {
    for (let attempt = 0; ; attempt++) {
      const answer = await fetcher(await client.sign(url(path), init)).catch((error: unknown) => error as Error);
      const failed = answer instanceof Error || answer.status >= 500;
      if (!failed || attempt >= RETRIES.length) {
        if (answer instanceof Error) throw new Error(`R2 did not answer for ${path}: ${answer.message}`);
        return answer;
      }
      await wait(RETRIES[attempt]!);
    }
  };
  return {
    async put(path, bytes, { type, cache, once }) {
      const answer = await send(path, {
        method: "PUT",
        body: new Uint8Array(bytes),
        headers: {
          "content-type": type,
          "cache-control": cache,
          "content-length": String(bytes.length),
          ...(once ? { "if-none-match": "*" } : {}),
        },
      });
      if (answer.ok) return "put";
      const reason = await why(answer);
      // A file already there: If-None-Match's 412, or, under the bucket lock on templates/ (Q560), its 409
      // before If-None-Match is even read. publish() then compares what is there with what it would send.
      if (once && (answer.status === 412 || reason === "HTTP 409 ObjectLockedByBucketPolicy")) return "exists";
      throw new Error(`R2 refused ${path}: ${reason}`);
    },
    async get(path) {
      const answer = await send(path, { method: "GET" });
      if (answer.status === 404) return undefined;
      if (!answer.ok) throw new Error(`R2 did not give ${path}: ${await why(answer)}`);
      return Buffer.from(await answer.arrayBuffer());
    },
  };
}

/** R2's own error code (S3's XML), with the HTTP status. */
async function why(answer: Response): Promise<string> {
  const text = await answer.text().catch(() => "");
  const code = /<Code>([^<]+)<\/Code>/.exec(text)?.[1];
  return `HTTP ${answer.status}${code ? ` ${code}` : ""}`;
}
