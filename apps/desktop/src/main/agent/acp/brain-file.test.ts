import { execFileSync } from "node:child_process";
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
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { slow } from "../../test-wait";
import { builtSandbox } from "../sandbox-for-tests";
import { windowsConfine } from "../windows-sandbox";
import { openNoLinks, readBrainFile, readConfined } from "./brain-file";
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

// Slice 9, Q809: on Windows the CLI may make a junction (no right needed); its files
// are read under its own SID, which reaches nothing of the maker's through one.
test.runIf(process.platform === "win32")(
  "on Windows, a file is read under Antigravity's SID: its own, and nothing through a junction",
  async () => {
    const outside = join(dir, "maker");
    mkdirSync(outside);
    writeFileSync(join(outside, "secret.png"), "the maker's own");
    const brain = join(home, ".gemini", "antigravity-cli", "brain");
    writeFileSync(join(brain, "s1", "own.png"), "own");
    const windows = { confine: windowsConfine(builtSandbox(), homedir(), {}, "antigravity"), tmp: join(dir, "tmp") };
    // Its home granted, as its first start does; then the junction, made as the CLI would.
    await windows.confine("cmd.exe", [], { write: [home] });
    symlinkSync(outside, join(brain, "s2"), "junction");
    const own = await readBrainFile(home, join(brain, "s1", "own.png"), 1000, windows);
    if (!("bytes" in own))
      for (const d of [dir, home, join(dir, "tmp")]) console.warn(execFileSync("icacls", [d], { encoding: "utf8" }));
    expect("bytes" in own && own.bytes.toString()).toBe("own");
    expect(await readBrainFile(home, join(brain, "s2", "secret.png"), 1000, windows)).toEqual({ problem: "outside" });
    expect(await readBrainFile(home, join(brain, "s1", "none.png"), 1000, windows)).toEqual({ problem: "missing" });
    // Past the main process's check, as a junction swapped in after it would be:
    // the CLI's SID reads nothing of the maker's through it.
    expect("bytes" in (await readConfined(windows, join(brain, "s2", "secret.png"), 1000))).toBe(false);
    // An empty file is empty.
    writeFileSync(join(brain, "s1", "empty.md"), "");
    const empty = await readBrainFile(home, join(brain, "s1", "empty.md"), 1000, windows);
    expect("bytes" in empty && empty.bytes.length).toBe(0);
  },
  slow(120_000),
);
