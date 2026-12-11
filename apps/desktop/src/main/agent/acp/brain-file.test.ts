import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { openNoLinks, readBrainFile } from "./brain-file";
import { ensureHome } from "./spawn";

let dir: string;
let home: string;
beforeEach(() => {
  // As it really is: on macOS the temporary folder is under /var, itself a link.
  dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-brain-")));
  home = join(dir, "antigravity");
  mkdirSync(join(home, ".gemini", "antigravity-cli", "brain", "s1"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

// Making a link needs rights Windows gives few; O_NOFOLLOW_ANY is macOS's.
test.runIf(process.platform === "darwin")(
  "on macOS, a file is never opened through a link at any step of its path",
  async () => {
    mkdirSync(join(dir, "real"));
    writeFileSync(join(dir, "real", "f"), "x");
    symlinkSync(join(dir, "real"), join(dir, "link"));
    await (await openNoLinks(join(dir, "real", "f"))).close();
    await expect(openNoLinks(join(dir, "link", "f"))).rejects.toMatchObject({ code: "ELOOP" });
  },
);

test.skipIf(process.platform === "win32")(
  "a home the CLI made a link reads nothing, and is made a folder again, its target untouched",
  async () => {
    const pictures = join(dir, "Pictures");
    mkdirSync(join(pictures, ".gemini", "antigravity-cli", "brain", "s1"), { recursive: true });
    writeFileSync(join(pictures, ".gemini", "antigravity-cli", "brain", "s1", "a.png"), "x");
    rmSync(home, { recursive: true });
    symlinkSync(pictures, home);
    expect(await readBrainFile(home, join(home, ".gemini", "antigravity-cli", "brain", "s1", "a.png"), 100)).toEqual({
      problem: "outside",
    });
    ensureHome(home);
    expect(lstatSync(home).isDirectory()).toBe(true);
    expect(existsSync(join(pictures, ".gemini", "antigravity-cli", "brain", "s1", "a.png"))).toBe(true);
  },
);

test("a file of the CLI's place is read, at most its limit", async () => {
  const file = join(home, ".gemini", "antigravity-cli", "brain", "s1", "plan.md");
  writeFileSync(file, "the plan");
  expect(await readBrainFile(home, file, 100)).toMatchObject({ bytes: Buffer.from("the plan") });
  expect(await readBrainFile(home, file, 3)).toEqual({ problem: "too-large" });
});

// Slice 9: on Windows the CLI may make a junction (no right needed); a file reached
// through one, or through a junction swapped in, is not read.
test.runIf(process.platform === "win32")("on Windows, a file reached through a junction is not read", async () => {
  const outside = join(dir, "maker");
  mkdirSync(outside);
  writeFileSync(join(outside, "secret.png"), "the maker's own");
  const session = join(home, ".gemini", "antigravity-cli", "brain", "s2");
  symlinkSync(outside, session, "junction");
  expect(await readBrainFile(home, join(session, "secret.png"), 1000)).toEqual({ problem: "outside" });
  // Its own file, read.
  writeFileSync(join(home, ".gemini", "antigravity-cli", "brain", "s1", "own.png"), "own");
  const own = await readBrainFile(home, join(home, ".gemini", "antigravity-cli", "brain", "s1", "own.png"), 1000);
  expect("bytes" in own && own.bytes.toString()).toBe("own");
});
