// For the tests only: bare repositories served over HTTP by `git http-backend`,
// as a host would serve them, so that both engines are tried on the same
// smart protocol. Optionally asks for a token, as a host does.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { withoutRepositoryEnv } from "./system-git";

export type GitServer = {
  /** The address of a repository of this server. */
  url(name: string): string;
  /** Makes an empty bare repository that takes pushes. */
  create(name: string): string;
  close(): Promise<void>;
};

export async function gitServer(root: string, token?: string): Promise<GitServer> {
  mkdirSync(root, { recursive: true });
  const server: Server = createServer((req, res) => {
    if (token) {
      const given = /^Basic (.+)$/.exec(req.headers.authorization ?? "")?.[1];
      const password = given ? Buffer.from(given, "base64").toString().split(":").slice(1).join(":") : undefined;
      if (password !== token) {
        res.writeHead(401, { "WWW-Authenticate": 'Basic realm="git"' });
        res.end();
        return;
      }
    }
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url ?? "/", "http://localhost");
      const cgi = spawn("git", ["http-backend"], {
        env: {
          ...withoutRepositoryEnv(process.env),
          GIT_PROJECT_ROOT: root,
          GIT_HTTP_EXPORT_ALL: "1",
          PATH_INFO: decodeURIComponent(url.pathname),
          QUERY_STRING: url.search.slice(1),
          REQUEST_METHOD: req.method ?? "GET",
          CONTENT_TYPE: req.headers["content-type"] ?? "",
          CONTENT_LENGTH: String(body.length),
          HTTP_CONTENT_ENCODING: String(req.headers["content-encoding"] ?? ""),
          GIT_PROTOCOL: String(req.headers["git-protocol"] ?? ""),
          REMOTE_USER: "tester",
          REMOTE_ADDR: "127.0.0.1",
        },
      });
      const out: Buffer[] = [];
      cgi.stdout.on("data", (c: Buffer) => out.push(c));
      cgi.on("close", () => {
        const all = Buffer.concat(out);
        const end = all.indexOf("\r\n\r\n");
        const head = all.subarray(0, end).toString();
        let status = 200;
        const headers: Record<string, string> = {};
        for (const line of head.split("\r\n")) {
          const [name, ...rest] = line.split(":");
          const value = rest.join(":").trim();
          if (!name) continue;
          if (name.toLowerCase() === "status") status = Number.parseInt(value, 10);
          else headers[name] = value;
        }
        res.writeHead(status, headers);
        res.end(all.subarray(end + 4));
      });
      // git http-backend may answer, and end, before it has read the whole
      // request: its answer is in its output, and the refused write (EPIPE) says nothing more.
      cgi.stdin.on("error", () => {});
      cgi.stdin.end(body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: (name) => `http://127.0.0.1:${port}/${name}.git`,
    create(name) {
      const dir = join(root, `${name}.git`);
      // Never the GIT_DIR of a git hook the tests run from: it would make that repository bare.
      const env = withoutRepositoryEnv(process.env);
      execFileSync("git", ["-c", "init.defaultBranch=main", "init", "-q", "--bare", dir], { env });
      execFileSync("git", ["--git-dir", dir, "config", "http.receivepack", "true"], { env });
      return dir;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
