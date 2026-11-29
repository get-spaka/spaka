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

export function r2Bucket(access: R2Access, fetcher: typeof fetch = fetch): Bucket {
  const client = new AwsClient({
    accessKeyId: access.keyId,
    secretAccessKey: access.secret,
    service: "s3",
    region: "auto",
  });
  const base = `https://${access.account}.r2.cloudflarestorage.com/${encodeURIComponent(access.bucket)}`;
  const url = (path: string) => `${base}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const send = async (path: string, init: RequestInit) => fetcher(await client.sign(url(path), init));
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
      if (once && answer.status === 412) return "exists";
      if (!answer.ok) throw new Error(`R2 refused ${path}: ${await why(answer)}`);
      return "put";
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
