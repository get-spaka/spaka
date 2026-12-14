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
import { linuxConfine } from "../linux-sandbox";
import { builtLinuxSandbox } from "../sandbox-for-tests";
import { AgyAccount } from "./account";
import { readBrainFile } from "./brain-file";
import { FAKE_AGENT } from "./fake-agent";
import { type AgyPlace, spawnAgy } from "./spawn";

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
  }, 120_000);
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

  test("writes in the website, its home and its temporary folder, and reaches nothing else", async () => {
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
  }, 120_000);

  test("signing in, or asking for the quota, makes no node_modules", async () => {
    await run("true", false);
    expect(existsSync(join(site, "node_modules"))).toBe(false);
  }, 120_000);

  test("a link it makes in its place to a maker's file is not followed", async () => {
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
  }, 120_000);

  test("a website's name is asked of the CLI", async () => {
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
  }, 120_000);
});
