// The changes not online yet (Q591): the published files that differ from
// those of the last publishing, counted without a build and named by page.
// A page's own file names that page; a page per record names its list; a
// datasource's records are content; pictures are counted together; anything
// else (styles, parts, blocks, the theme) shows on every page.
import type { PageRoute, PendingChange } from "../../shared/ipc";

const PAGE_EXTENSIONS = [".liquid", ".html", ".md"];
const PICTURES = new Set(["media", "pictures"]);

/** The page a page file is, without the runtime: "pages/menu.liquid" is "/menu", "pages/index.liquid" is "/". */
function routeOfFile(file: string): string | undefined {
  if (!file.startsWith("pages/")) return undefined;
  const ext = PAGE_EXTENSIONS.find((e) => file.endsWith(e));
  if (!ext) return undefined;
  const route = file.slice("pages/".length, -ext.length).replace(/(^|\/)index$/, "");
  return `/${route}`.replace(/\/+$/, "") || "/";
}

/**
 * What changed between the files published last and the files now (both
 * path → content hash, the published ones only), in the order the popover
 * lists it: the pages, then the content, the pictures, every page.
 */
export function pendingChanges(
  before: Record<string, string>,
  now: Record<string, string>,
  routes: PageRoute[],
): PendingChange[] {
  const changed = new Map<string, "added" | "changed" | "removed">();
  for (const [path, hash] of Object.entries(now))
    if (!(path in before)) changed.set(path, "added");
    else if (before[path] !== hash) changed.set(path, "changed");
  for (const path of Object.keys(before)) if (!(path in now)) changed.set(path, "removed");

  const pages = new Map<string, PendingChange & { kind: "page" | "records" }>();
  const content = new Set<string>();
  let pictures = 0;
  let everywhere = 0;
  for (const [path, how] of changed) {
    const top = path.split("/")[0] ?? "";
    if (top === "pages" && PAGE_EXTENSIONS.some((e) => path.endsWith(e))) {
      const shown = routes.filter((r) => r.file === path);
      const records = shown.filter((r) => r.record);
      if (records.length) {
        pages.set(path, { kind: "records", group: records[0]!.group ?? records[0]!.record!.datasource });
        continue;
      }
      const route = shown[0]?.route ?? routeOfFile(path);
      // A page with brackets the runtime gives no address yet: its list's name.
      const bracket = path.match(/\[([^\]]+)\]/)?.[1];
      if (bracket && !shown.length) pages.set(path, { kind: "records", group: bracket });
      else if (route) pages.set(path, { kind: "page", route, ...(how === "changed" ? {} : { how }) });
      continue;
    }
    if (top === "data") {
      const datasource = path.split("/")[1]?.replace(/\.[^.]+$/, "");
      if (datasource) content.add(datasource);
      continue;
    }
    if (PICTURES.has(top)) {
      pictures++;
      continue;
    }
    everywhere++;
  }
  const order = (a: PendingChange, b: PendingChange) =>
    a.kind === "page" && b.kind === "page"
      ? a.route === "/"
        ? -1
        : b.route === "/"
          ? 1
          : a.route.localeCompare(b.route)
      : a.kind === "page"
        ? -1
        : b.kind === "page"
          ? 1
          : 0;
  return [
    ...[...pages.values()].sort(order),
    ...[...content].sort().map((datasource): PendingChange => ({ kind: "content", datasource })),
    ...(pictures ? [{ kind: "pictures", count: pictures } as const] : []),
    ...(everywhere ? [{ kind: "everywhere", count: everywhere } as const] : []),
  ];
}
