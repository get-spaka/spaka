import { expect, test } from "vitest";
import { applyChunks, parsePatch, patchedPaths, previewPatch } from "./patch";

const CSS = ":root {\n  --color-primary: #224;\n  --color-accent: #e94;\n}\n\nbody {\n  margin: 0;\n}\n";

test("a patch adds, changes and deletes files", () => {
  const { ops } = parsePatch(
    "*** Begin Patch\n*** Add File: pages/about.liquid\n+<h1>About</h1>\n+<p>Us</p>\n*** Update File: theme.css\n@@ :root {\n-  --color-primary: #224;\n+  --color-primary: #a33;\n   --color-accent: #e94;\n*** Delete File: old.md\n*** End Patch\n",
  );
  expect(ops.map((o) => `${o.kind} ${o.path}`)).toEqual([
    "add pages/about.liquid",
    "update theme.css",
    "delete old.md",
  ]);
  const update = ops[1]!;
  if (update.kind !== "update") throw new Error("not an update");
  expect(applyChunks(CSS, update.chunks, "theme.css")).toBe(CSS.replace("#224", "#a33"));
});

test("a change is placed despite spaces at the ends of lines, and refused when its lines are not there", () => {
  const { ops } = parsePatch(
    "*** Begin Patch\n*** Update File: theme.css\n body {\n-  margin: 0;  \n+  margin: 1rem;\n*** End Patch",
  );
  const op = ops[0]!;
  if (op.kind !== "update") throw new Error("not an update");
  expect(applyChunks(CSS, op.chunks, "theme.css")).toContain("margin: 1rem;");
  expect(() => applyChunks("p { color: red; }\n", op.chunks, "theme.css")).toThrow(/not in the file/);
});

test("lines added alone go after the line of their @@, else at the end", () => {
  const after = parsePatch("*** Begin Patch\n*** Update File: a.css\n@@ body {\n+  color: red;\n*** End Patch").ops[0]!;
  const end = parsePatch("*** Begin Patch\n*** Update File: a.css\n+footer {}\n*** End Patch").ops[0]!;
  if (after.kind !== "update" || end.kind !== "update") throw new Error("not updates");
  expect(applyChunks(CSS, after.chunks, "a.css")).toContain("body {\n  color: red;\n  margin: 0;");
  expect(applyChunks(CSS, end.chunks, "a.css").endsWith("}\nfooter {}\n")).toBe(true);
});

test("a patch that does not read says why", () => {
  expect(() => parsePatch("*** Add File: x\n+a\n*** End Patch")).toThrow(/starts with/);
  expect(() => parsePatch("*** Begin Patch\n*** Add File: x\n+a\n")).toThrow(/ends with/);
  expect(() => parsePatch("*** Begin Patch\n*** Add File: x\nno plus\n*** End Patch")).toThrow(/starts with \+/);
  expect(patchedPaths("*** Begin Patch\n*** Update File: a.css\n*** Move to: b.css\n")).toEqual(["a.css", "b.css"]);
  expect(patchedPaths(42)).toEqual([]);
});

test("a patch under way shows a new file line by line, character by character on its last line", () => {
  const read = () => undefined;
  const repair = (piece: string) => piece;
  expect(previewPatch("*** Begin Pa", read, repair)).toEqual([]);
  expect(previewPatch("*** Begin Patch\n*** Add File: pages/index.liquid\n+<h1>Fle", read, repair)).toEqual([
    { path: "pages/index.liquid", content: "<h1>Fle\n" },
  ]);
  expect(
    previewPatch("*** Begin Patch\n*** Add File: pages/index.liquid\n+<h1>Fleur</h1>\n+<p>", read, repair)[0]!.content,
  ).toBe("<h1>Fleur</h1>\n<p>\n");
});

test("a change under way is shown in place as far as it has arrived, its last line once whole", () => {
  const page = "<header>Logo</header>\n<main>\n<h1>Old title</h1>\n</main>\n<footer>2026</footer>\n";
  const read = (path: string) => (path === "pages/index.liquid" ? page : undefined);
  const repair = (piece: string) => piece;
  const head = "*** Begin Patch\n*** Update File: pages/index.liquid\n@@ <main>\n-<h1>Old title</h1>\n+<h1>New";
  // The + line under way is shown; the - line, whole, is gone.
  expect(previewPatch(head, read, repair)[0]!.content).toBe(page.replace("Old title</h1>", "New"));
  // A - line under way is not shown yet.
  expect(
    previewPatch("*** Begin Patch\n*** Update File: pages/index.liquid\n-<h1>Old ti", read, repair)[0]!.content,
  ).toBe(page);
  // A stylesheet's change under way (no repair) waits until whole.
  const none = () => undefined;
  expect(previewPatch(head, read, none)[0]!.content).toBe(page);
});
