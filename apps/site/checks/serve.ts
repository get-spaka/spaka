// A built site served as its Worker serves it (wrangler.jsonc): a folder's
// index.html for its address, the address without its last slash sent to the
// one with it, and an address that matches nothing answered 404 with the
// nearest 404 page, so /fr/… gets the French one.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".xml": "application/xml",
  ".txt": "text/plain",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".pf_meta": "application/octet-stream",
};

/** The file an address names in `root`, if any: "/docs/" is docs/index.html. */
export function fileFor(root: string, pathname: string): string | undefined {
  const path = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(root, path);
  if (!file.startsWith(root)) return undefined;
  if (path.endsWith("/")) return existsSync(join(file, "index.html")) ? join(file, "index.html") : undefined;
  return existsSync(file) && statSync(file).isFile() ? file : undefined;
}

export type Served = { url: string; close: () => Promise<void> };

/** Serves the built site in `root` on a free port of this computer. */
export async function serve(root: string): Promise<Served> {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const file = fileFor(root, pathname);
    if (file) {
      response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      response.end(readFileSync(file));
      return;
    }
    if (!pathname.endsWith("/") && fileFor(root, `${pathname}/`)) {
      response.writeHead(307, { location: `${pathname}/` });
      response.end();
      return;
    }
    const notFound = pathname.startsWith("/fr/") ? join(root, "fr/404.html") : join(root, "404.html");
    response.writeHead(404, { "content-type": TYPES[".html"] });
    response.end(existsSync(notFound) ? readFileSync(notFound) : "Not found");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
