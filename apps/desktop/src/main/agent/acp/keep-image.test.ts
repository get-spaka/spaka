import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";
import { keepImageTool } from "./keep-image";

let dir: string;
let home: string;
let root: string;
let brain: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-keep-image-"));
  home = join(dir, "home");
  root = join(dir, "site");
  brain = join(home, ".gemini", "antigravity-cli", "brain", "s1");
  mkdirSync(brain, { recursive: true });
  mkdirSync(root, { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const png = async () =>
  (await import("sharp"))
    .default({ create: { width: 20, height: 10, channels: 3, background: "#369" } })
    .png()
    .toBuffer();
const run = (path: string) =>
  keepImageTool(home, root, () => new Date("2026-12-11T00:00:00Z")).run({
    path,
    prompt: "A blue texture",
    name: "texture",
    alt: "Une texture bleue",
  });
const said = async (path: string) => {
  const first = (await run(path))[0];
  return first?.type === "text" ? first.text : "";
};

test("an image the CLI saved in its own place goes into media/ as WebP, with how it was made", async () => {
  const file = join(brain, "texture_1.png");
  writeFileSync(file, await png());
  expect(await said(`file://${file}`)).toContain("Added as /media/texture.webp (20×10)");
  expect(existsSync(join(root, "media", "texture.webp"))).toBe(true);
  expect(JSON.parse(readFileSync(join(root, "media", "texture.json"), "utf8"))).toMatchObject({
    alt: "Une texture bleue",
    generated: { model: "Antigravity", prompt: "A blue texture", date: "2026-12-11T00:00:00.000Z" },
  });
});

test("a file outside the CLI's place is never taken, not even through ..", async () => {
  const outside = join(dir, "secret.png");
  writeFileSync(outside, await png());
  expect(await said(outside)).toContain("only an image your own generate_image saved");
  expect(await said(join(brain, "..", "..", "..", "..", "secret.png"))).toContain("only an image");
  expect(existsSync(join(root, "media"))).toBe(false);
});

test("a file that is not an image, or is missing, says so", async () => {
  writeFileSync(join(brain, "notes.png"), "not an image");
  expect(await said(join(brain, "notes.png"))).toContain("not an image Spaka can use");
  expect(await said(join(brain, "gone.png"))).toContain("does not exist");
});

test("a file:// address, its spaces written %20, is the file it names", async () => {
  const folder = join(brain, "Application Support");
  mkdirSync(folder);
  writeFileSync(join(folder, "t.png"), await png());
  expect(await said(pathToFileURL(join(folder, "t.png")).href)).toContain("/media/texture.webp");
});

test("a folder in the CLI's place is no image", async () => {
  mkdirSync(join(brain, "folder.png"));
  expect(await said(join(brain, "folder.png"))).toContain("not an image file");
});

// Making a link needs rights Windows gives few.
test.skipIf(process.platform === "win32")("a link in the CLI's place to a file outside it is refused", async () => {
  const outside = join(dir, "private.png");
  writeFileSync(outside, await png());
  symlinkSync(outside, join(brain, "link.png"));
  expect(await said(join(brain, "link.png"))).toContain("takes only an image your own generate_image saved");
  expect(existsSync(join(root, "media", "texture.webp"))).toBe(false);
});

test("a wide image is kept at most 2400 px wide, and one of too many pixels is refused", async () => {
  const sharp = (await import("sharp")).default;
  const wide = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: "#369" } })
      .png()
      .toBuffer();
  writeFileSync(join(brain, "wide.png"), await wide(3000, 1000));
  expect(await said(join(brain, "wide.png"))).toContain("(2400×800)");
  writeFileSync(join(brain, "huge.png"), await wide(8000, 8000));
  expect(await said(join(brain, "huge.png"))).toContain("not an image Spaka can use");
});

test.skipIf(process.platform === "win32")(
  "the CLI's place, or a folder in it, made a link to the maker's folder, gives nothing",
  async () => {
    const pictures = join(dir, "Pictures");
    mkdirSync(pictures);
    writeFileSync(join(pictures, "a.png"), await png());
    // A folder of the CLI's place swapped for a link.
    symlinkSync(pictures, join(brain, "..", "s2"));
    expect(await said(join(brain, "..", "s2", "a.png"))).toContain("takes only an image your own generate_image saved");
    // The place itself swapped for a link.
    const place = join(home, ".gemini", "antigravity-cli", "brain");
    rmSync(place, { recursive: true });
    symlinkSync(pictures, place);
    expect(await said(join(place, "a.png"))).toContain("takes only an image your own generate_image saved");
    expect(await said(join(pictures, "a.png"))).toContain("takes only an image your own generate_image saved");
    expect(existsSync(join(root, "media", "texture.webp"))).toBe(false);
  },
);

test.skipIf(process.platform === "win32")("a hard link to a file elsewhere is refused", async () => {
  const outside = join(dir, "private.png");
  writeFileSync(outside, await png());
  linkSync(outside, join(brain, "hard.png"));
  expect(await said(join(brain, "hard.png"))).toContain("takes only an image your own generate_image saved");
});
