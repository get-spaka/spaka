import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { diskSource, openNoLinks } from "./node.ts";

test("reads a project folder, skipping hidden folders, and never outside it", () => {
  const root = mkdtempSync(join(tmpdir(), "spaka-runtime-"));
  mkdirSync(join(root, "pages/blog"), { recursive: true });
  mkdirSync(join(root, ".spaka/skills"), { recursive: true });
  writeFileSync(join(root, "pages/index.liquid"), "home");
  writeFileSync(join(root, "pages/blog/a.liquid"), "a");
  writeFileSync(join(root, ".spaka/project.json"), "{}");
  writeFileSync(join(root, "secret.txt"), "s");
  const source = diskSource(root);
  expect(source.list("pages")).toEqual(["pages/blog/a.liquid", "pages/index.liquid"]);
  expect(source.read("pages/index.liquid")).toBe("home");
  expect(source.read("pages/../secret.txt")).toBeUndefined();
  expect(source.read("nope.liquid")).toBeUndefined();
  expect(source.list("nope")).toEqual([]);
});

// Making a link needs rights Windows gives few.
test.skipIf(process.platform === "win32")("a file is opened through no link, at any step of its path", () => {
  // As it really is: on macOS the temporary folder is under /var, itself a link.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-no-links-")));
  try {
    mkdirSync(join(dir, "real", "deep"), { recursive: true });
    writeFileSync(join(dir, "real", "deep", "f"), "x");
    symlinkSync(join(dir, "real"), join(dir, "link"));
    symlinkSync(join(dir, "real", "deep", "f"), join(dir, "file-link"));
    const fd = openNoLinks(join(dir, "real", "deep", "f"));
    expect(readFileSync(fd, "utf8")).toBe("x");
    closeSync(fd);
    const code = (path: string) => {
      try {
        closeSync(openNoLinks(path));
        return "opened";
      } catch (error) {
        return (error as NodeJS.ErrnoException).code;
      }
    };
    expect(code(join(dir, "link", "deep", "f"))).toBe("ELOOP");
    expect(code(join(dir, "file-link"))).toBe("ELOOP");
    expect(code(join(dir, "real", "none"))).toBe("ENOENT");
    expect(code(join(dir, "real", "deep", "f", "g"))).toBe("ENOTDIR");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
