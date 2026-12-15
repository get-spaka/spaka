// Antigravity's CLI on Linux under Spaka's sandbox (ADR 0025), with the fake
// CLI: what it reaches, its pseudo-terminal, and how its files are read back.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { slow } from "../../test-wait";
import { linuxConfine } from "../linux-sandbox";
import { builtLinuxSandbox } from "../sandbox-for-tests";
import { AgyAccount } from "./account";
import { readBrainFile } from "./brain-file";
import { FAKE_AGENT } from "./fake-agent";
import { type AgyPlace, spawnAgy, watchSight } from "./spawn";

describe.runIf(process.platform === "linux")("Antigravity under Spaka's sandbox on Linux", () => {
  const electron = createRequire(import.meta.url)("electron") as unknown as string;
  let dir: string;
  let home: string;
  let site: string;
  let place: AgyPlace;
  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-agy-linux-")));
    home = join(dir, "antigravity");
    site = join(dir, "site");
    for (const made of [home, site]) mkdirSync(made);
    writeFileSync(join(dir, "secret.txt"), "the maker's file");
    place = {
      confine: linuxConfine(builtLinuxSandbox(), {
        hidden: () => [homedir(), dir],
        checkDir: dir,
        node: { executable: electron, readable: [dirname(electron)] },
      }),
      tmp: join(dir, "antigravity-tmp"),
    };
  }, slow(120_000));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  /** A shell in the CLI's stead, which the session starts as it starts the CLI: what it printed. */
  async function run(script: string, acp?: false): Promise<string> {
    const tool = join(dir, "tool");
    mkdirSync(tool, { recursive: true });
    writeFileSync(join(tool, "agy"), `#!/bin/bash\n${script}\n`, { mode: 0o755 });
    const child = await spawnAgy({ cmd: join(tool, "agy"), args: [], cwd: site, home, sandbox: true, place, acp });
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d));
    child.stderr.on("data", (d: Buffer) => (out += d));
    child.stdin.end();
    await new Promise((done) => child.on("close", done));
    return out;
  }
  const t = (name: string, command: string) =>
    `if { ${command}; } >/dev/null 2>&1; then echo ${name}=yes; else echo ${name}=no; fi`;

  test(
    "writes in the website, its home and its temporary folder, and reaches nothing else",
    async () => {
      const out = await run(
        [
          t("write_site", "echo a > written.txt"),
          t("write_home", 'echo a > "$HOME/kept.txt"'),
          t("write_config", 'mkdir -p "$XDG_CONFIG_HOME" && echo a > "$XDG_CONFIG_HOME/a"'),
          t("write_tmp", 'echo a > "$TMPDIR/t.txt"'),
          t("write_packages", "echo a > node_modules/a"),
          t("move_packages", "mv node_modules elsewhere"),
          t("write_maker", `echo a > '${homedir()}/spaka-outside.txt'`),
          t("read_secret", `cat '${dir}/secret.txt'`),
          t("terminal", "script -qec true /dev/null"),
        ].join("\n"),
      );
      expect(out.trim().split("\n")).toEqual([
        "write_site=yes",
        "write_home=yes",
        "write_config=yes",
        "write_tmp=yes",
        "write_packages=no",
        "move_packages=no",
        "write_maker=no",
        "read_secret=no",
        "terminal=yes",
      ]);
      expect(readFileSync(join(home, ".config", "a"), "utf8")).toBe("a\n");
      expect(readFileSync(join(place.tmp, "t.txt"), "utf8")).toBe("a\n");
      expect(readdirSync(join(site, "node_modules"))).toEqual([]);
    },
    slow(120_000),
  );

  test(
    "a project that comes in sight after the CLI started is noticed, and no other",
    async () => {
      // In the CLI's sight, as a folder of another disk is, with a link to it in the home.
      const outside = realpathSync(mkdtempSync(join(tmpdir(), "spaka-agy-outside-")));
      try {
        const own = join(outside, "a");
        const kept = join(home, "..", "kept");
        for (const made of [own, kept]) mkdirSync(made);
        symlinkSync(outside, join(dir, "www"));
        const projects = [own, join(outside, "away")];
        const confine = linuxConfine(builtLinuxSandbox(), {
          hidden: () => [homedir(), dir, ...projects],
          checkDir: dir,
          node: { executable: electron, readable: [dirname(electron)] },
        });
        const start = () =>
          watchSight({
            ...{ cmd: "/bin/true", args: [], cwd: own, home, sandbox: true, readable: [outside] },
            place: { confine, tmp: place.tmp, emptied: confine.emptied },
          })!;
        const first = start();
        expect(first()).toBe(false);
        // Where everything is already out of sight: the home, a removable disk.
        projects.push(kept, "/mnt/d/site", "/media/u/site");
        expect(first()).toBe(false);
        // Known before, its folder back since.
        mkdirSync(join(outside, "away"));
        expect(first()).toBe(true);
        const second = start();
        expect(second()).toBe(false);
        // Removed and made again at once, as by a new clone: it may be given the old one's number.
        // Its time of birth goes by the system's clock, which moves every few milliseconds.
        await new Promise((done) => setTimeout(done, 50));
        rmSync(join(outside, "away"), { recursive: true });
        mkdirSync(join(outside, "away"));
        expect(second()).toBe(true);
        const again = start();
        expect(again()).toBe(false);
        // Opened through a link in the home, and one inside the CLI's own project.
        mkdirSync(join(outside, "b"));
        projects.push(join(dir, "www", "b"));
        expect(again()).toBe(true);
        const third = start();
        mkdirSync(join(own, "inner"));
        expect(third()).toBe(false);
        projects.push(join(own, "inner"));
        expect(third()).toBe(true);
      } finally {
        rmSync(outside, { recursive: true, force: true });
      }
    },
    slow(120_000),
  );

  test(
    "signing in, or asking for the quota, makes no node_modules",
    async () => {
      await run("true", false);
      expect(existsSync(join(site, "node_modules"))).toBe(false);
    },
    slow(120_000),
  );

  test(
    "a link it makes in its place to a maker's file is not followed",
    async () => {
      const brain = join(home, ".gemini", "antigravity-cli", "brain");
      const out = await run(
        `mkdir -p '${brain}/s1' && echo plan > '${brain}/s1/plan.md' && ln -s '${dir}' '${brain}/s2' && echo made`,
      );
      expect(out.trim()).toBe("made");
      expect(await readBrainFile(home, join(brain, "s1", "plan.md"), 100)).toMatchObject({
        bytes: Buffer.from("plan\n"),
      });
      expect(await readBrainFile(home, join(brain, "s2", "secret.txt"), 100)).toEqual({ problem: "outside" });
      symlinkSync(join(dir, "secret.txt"), join(brain, "s1", "secret.txt"));
      expect(await readBrainFile(home, join(brain, "s1", "secret.txt"), 100)).toEqual({ problem: "outside" });
    },
    slow(120_000),
  );

  test(
    "a website's name is asked of the CLI",
    async () => {
      const tool = join(dir, "fake");
      mkdirSync(tool);
      writeFileSync(join(tool, "agy.cjs"), FAKE_AGENT);
      process.env.FAKE_ACP_SCRIPT = join(tool, "script.json");
      process.env.FAKE_ACP_LOG = join(home, "agent.log");
      const text = { update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Chez Léa" } } };
      writeFileSync(process.env.FAKE_ACP_SCRIPT, JSON.stringify({ turns: [[text]] }));
      const account = new AgyAccount({
        home,
        command: async () => ({ cmd: process.execPath, args: [join(tool, "agy.cjs")], readable: [tool] }),
        sandbox: true,
        place,
        changed: () => {},
      });
      expect(await account.name("gemini-4-hydrogen", "Name it.", "Ma boulangerie", 60_000)).toBe("Chez Léa");
    },
    slow(120_000),
  );
});
