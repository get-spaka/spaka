// The changes not online yet, named by page (Q591).
import { expect, test } from "vitest";
import type { PageRoute } from "../../shared/ipc";
import { pendingChanges } from "./changes";

const routes: PageRoute[] = [
  { route: "/", file: "pages/index.liquid" },
  { route: "/menu", file: "pages/menu.liquid" },
  { route: "/notes", file: "pages/notes/index.liquid" },
  {
    route: "/notes/spring",
    file: "pages/notes/[blog].liquid",
    record: { datasource: "blog", id: "spring" },
    group: "Notes",
    title: "Spring",
  },
  {
    route: "/notes/summer",
    file: "pages/notes/[blog].liquid",
    record: { datasource: "blog", id: "summer" },
    group: "Notes",
    title: "Summer",
  },
];

const published = {
  "pages/index.liquid": "a",
  "pages/menu.liquid": "b",
  "pages/old.liquid": "c",
  "pages/notes/index.liquid": "d",
  "pages/notes/[blog].liquid": "e",
  "data/hours/hours.json": "f",
  "media/bread.jpg": "g",
  "styles/site.css": "h",
};

test("nothing changed, nothing listed", () => {
  expect(pendingChanges(published, { ...published }, routes)).toEqual([]);
});

test("each page by its address, home first; added and removed said; records by their list", () => {
  const now: Record<string, string> = {
    ...published,
    "pages/menu.liquid": "b2",
    "pages/index.liquid": "a2",
    "pages/contact.liquid": "new",
    "pages/notes/[blog].liquid": "e2",
  };
  delete now["pages/old.liquid"];
  expect(pendingChanges(published, now, [...routes, { route: "/contact", file: "pages/contact.liquid" }])).toEqual([
    { kind: "page", route: "/" },
    { kind: "page", route: "/contact", how: "added" },
    { kind: "page", route: "/menu" },
    { kind: "page", route: "/old", how: "removed" },
    { kind: "records", group: "Notes" },
  ]);
});

test("content by datasource, pictures and what every page shows counted together", () => {
  const now = {
    ...published,
    "data/hours/hours.json": "f2",
    "data/blog/autumn.md": "new",
    "media/bread.jpg": "g2",
    "media/croissant.webp": "new",
    "styles/site.css": "h2",
    "theme.css": "new",
  };
  expect(pendingChanges(published, now, routes)).toEqual([
    { kind: "content", datasource: "blog" },
    { kind: "content", datasource: "hours" },
    { kind: "pictures", count: 2 },
    { kind: "everywhere", count: 2 },
  ]);
});
