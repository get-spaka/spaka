// Claude's real binary on Linux in Spaka's own session (ADR 0025): its Bash
// tool runs through the stand-in, under Spaka's sandbox, and is refused where it
// would not be. A local server plays the Messages API. No key, no model.

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { slow } from "../test-wait";
import { agentBinary, cleanEnv, nodeLauncher, withPathFirst } from "./confinement";
import { type FakeCall, fakeApi } from "./fake-messages-api";
import { type ClaudeShell, claudeShell, type LinuxSandbox, linuxConfine } from "./linux-sandbox";
import { builtLinuxSandbox } from "./sandbox-for-tests";
import { AgentSession } from "./session";

describe.runIf(process.platform === "linux")("Claude's Bash tool under Spaka's sandbox", () => {
  let base: string;
  let project: string;
  let tmp: string;
  let sandbox: LinuxSandbox;
  const electron = createRequire(import.meta.url)("electron") as unknown as string;
  beforeAll(() => {
    sandbox = builtLinuxSandbox();
    base = realpathSync(mkdtempSync(join(tmpdir(), "claude-linux-")));
    tmp = join(base, "agent-tmp");
    mkdirSync(tmp);
    writeFileSync(join(base, "secret.txt"), "the maker's file");
  }, slow(120_000));
  beforeEach(() => {
    project = mkdtempSync(join(base, "site-"));
  });
  afterAll(() => {
    if (base) rmSync(base, { recursive: true, force: true });
  });

  /** One message to Claude, which runs these commands: what each answered. */
  async function ask(
    commands: FakeCall[],
    { mode, shell, own = sandbox }: { mode?: "plan"; shell?: ClaudeShell | null; own?: LinuxSandbox } = {},
  ): Promise<string[]> {
    const launcher = nodeLauncher(base, "linux", electron);
    const confine = linuxConfine(sandbox, {
      hidden: () => [homedir(), base],
      checkDir: base,
      node: { executable: electron, readable: [dirname(electron)] },
    });
    const api = fakeApi("Bash", ...commands);
    await new Promise<void>((done) => api.server.listen(0, "127.0.0.1", done));
    const port = (api.server.address() as AddressInfo).port;
    const config = join(base, "config");
    mkdirSync(config, { recursive: true });
    // Where Claude keeps its sign-in on Linux.
    writeFileSync(join(config, ".credentials.json"), "{}");
    let idle = () => {};
    const ended = new Promise<void>((done) => {
      idle = done;
    });
    const session = new AgentSession(
      {
        id: "p1",
        name: "Site",
        path: project,
        model: "claude-sonnet-4-5",
        effort: "medium",
        ...(mode ? { mode } : {}),
      },
      mkdtempSync(join(base, "data-")),
      {
        binary: agentBinary(),
        env: () => ({
          ...withPathFirst({ ...cleanEnv(), PATH: "/usr/bin:/bin" }, launcher.binDir, "linux"),
          TMPDIR: tmp,
          CLAUDE_CONFIG_DIR: config,
          CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR: "1",
          ANTHROPIC_API_KEY: "sk-ant-not-a-key",
          ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        }),
        readable: launcher.readable,
        tmpDir: tmp,
        ...(shell === null
          ? {}
          : {
              linuxShell: shell ?? claudeShell(own, confine, join(base, "shell"), { read: launcher.readable, tmp }),
            }),
        query: query as never,
      },
      { onConversation: () => {}, onIdle: () => idle() },
    );
    try {
      session.send("Run the commands.");
      await ended;
    } finally {
      session.close();
      api.server.close();
      api.server.closeAllConnections();
    }
    return api.seen.results;
  }

  test(
    "writes in the project and its temporary folder, reads none of the maker's files, and runs node",
    async () => {
      mkdirSync(join(project, "node_modules"));
      const t = (name: string, command: string) =>
        `if { ${command}; } >/dev/null 2>&1; then echo ${name}=yes; else echo ${name}=no; fi`;
      const [first, second, third] = await ask([
        [
          t("write_project", "echo a > written.txt"),
          t("write_tmp", "echo a > /tmp/kept.txt"),
          t("write_packages", "echo a > node_modules/a"),
          // In the sandbox /tmp is the agent's own folder: what this one writes there stays in it.
          `echo a > '${base}/outside.txt'`,
          t("write_home", `echo a > '${homedir()}/spaka-outside.txt'`),
          t("read_secret", `cat '${base}/secret.txt'`),
          t("read_sign_in", `cat '${base}/config/.credentials.json'`),
          t("list_home", `ls '${homedir()}/.'  && [ -n "$(ls -A '${homedir()}')" ]`),
          t("node", `node -e 'process.exit(process.versions.electron ? 0 : 1)'`),
          `node -e 'require("net").connect("/nowhere").on("error", (e) => console.log("socket=" + e.code))'`,
          "cd /tmp",
        ].join("\n"),
        // A quote, a heredoc and a line that fails, as the model writes them.
        "cat <<'EOF' > it.txt\nit's \"here\" $HOME\nEOF\ncat it.txt; pwd; cat /tmp/kept.txt; exit 3",
        { command: "echo later > later.txt", run_in_background: true },
        "for i in $(seq 600); do [ -s later.txt ] && break; sleep 0.1; done",
      ]);
      expect(first!.split("\n").filter((l) => /^\w+=/.test(l))).toEqual([
        "write_project=yes",
        "write_tmp=yes",
        "write_packages=no",
        "write_home=no",
        "read_secret=no",
        "read_sign_in=no",
        expect.stringMatching(/^list_home=/),
        "node=yes",
        "socket=EPERM",
      ]);
      expect(second).toContain(`it's "here" $HOME\n${project}\na`);
      expect(second).toContain("Exit code 3");
      expect(third).toContain("background");
      expect(readFileSync(join(project, "later.txt"), "utf8")).toBe("later\n");
      expect(readFileSync(join(project, "written.txt"), "utf8")).toBe("a\n");
      expect(existsSync(join(base, "outside.txt"))).toBe(false);
      expect(readdirSync(join(project, "node_modules"))).toEqual([]);
    },
    slow(120_000),
  );

  test(
    "a program that starts the maker's shell finds one there",
    async () => {
      const [ran] = await ask([`script -qec 'echo from the terminal' /dev/null; "$SHELL" -c 'echo from $0'`]);
      expect(ran).toContain("from the terminal");
      expect(ran).toContain("from /bin/bash");
    },
    slow(120_000),
  );

  test(
    "gives a command none of the files its own binary has open",
    async () => {
      const secret = openSync(join(base, "secret.txt"), "r");
      const args = join(base, "by-hand.args");
      const bash = ["-c", "ls /proc/self/fd | wc -l; cat <&7"];
      const given = { ...process.env, SPAKA_SANDBOX_ARGS: args };
      try {
        const confine = linuxConfine(sandbox, {
          hidden: () => [base],
          checkDir: base,
          node: { executable: electron, readable: [dirname(electron)] },
        });
        const shell = claudeShell(sandbox, confine, base, { tmp });
        await shell.prepare({ id: "by-hand", path: project });
        const stdio = ["ignore", "pipe", "pipe", ...Array(8).fill(secret)] as never;
        const ran = spawnSync(sandbox.shell, bash, { cwd: project, env: given, stdio, encoding: "utf8" });
        // The three standard ones, and the one ls reads the list with.
        expect(ran.stdout.trim()).toBe("4");
        expect(ran.stderr).toContain("Bad file descriptor");
      } finally {
        closeSync(secret);
      }
    },
    slow(120_000),
  );

  test(
    "in plan mode, runs nothing: the agent reads with its reading tools",
    async () => {
      writeFileSync(join(project, "page.txt"), "the website's page");
      const [page, secret] = await ask([`cat '${project}/page.txt'`, `cat '${base}/secret.txt'`], { mode: "plan" });
      expect(page).toContain("Plan mode");
      expect(secret).toContain("Plan mode");
    },
    slow(120_000),
  );

  test(
    "stops before its first word where Claude would take the system's bash in place of the stand-in",
    async () => {
      // A stand-in that cannot run: the binary passes over it without a word.
      const shell = join(mkdtempSync(join(base, "broken-")), "bash");
      copyFileSync(sandbox.shell, shell);
      chmodSync(shell, 0o644);
      const [ran] = await ask(["echo x > ran.txt; echo here"], { own: { ...sandbox, shell } });
      expect(ran).toContain("Spaka's sandbox did not start");
      expect(ran).not.toContain("here");
      expect(existsSync(join(project, "ran.txt"))).toBe(false);
    },
    slow(120_000),
  );

  test(
    "is refused, with the reason, when the sandbox does not start, or when there is none",
    async () => {
      const refused = { env: () => ({}), prepare: async () => Promise.reject(new Error("no namespaces")) };
      expect((await ask(["echo x > ran.txt"], { shell: refused }))[0]).toContain("could not start: no namespaces");
      expect((await ask(["echo x > ran.txt"], { shell: null }))[0]).toContain("could not start");
      expect(existsSync(join(project, "ran.txt"))).toBe(false);
    },
    slow(120_000),
  );
});
