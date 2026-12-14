// Slice 2's first try of the Antigravity CLI on Windows (docs/plans/antigravity.md):
// Spaka's pinned copy, downloaded and checked, run as `antigravity acp` under
// spaka-sandbox.exe (ADR 0019) beside the same run unconfined. What it
// answers is printed for the plan's findings. It downloads about 95 MB, so it
// runs only when SPAKA_AGY_WINDOWS_PROBE is set.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../test-wait";
import { connect } from "./acp/connection";
import { ensureAgy } from "./antigravity-cli";
import { builtSandbox } from "./sandbox-for-tests";
import { confined, foldersAbove, grant, longPath, type WindowsSandbox } from "./windows-sandbox";

const probe = process.platform === "win32" && !!process.env.SPAKA_AGY_WINDOWS_PROBE;

describe.runIf(probe)("the Antigravity CLI on Windows (slice 2's first try)", () => {
  let base: string;
  let program: string;
  let sandbox: WindowsSandbox;

  beforeAll(async () => {
    base = longPath(mkdtempSync(join(tmpdir(), "agy-")));
    const started = Date.now();
    program = await ensureAgy(join(base, "data"));
    console.log(`[agy] downloaded and checked in ${Date.now() - started} ms: ${program}`);
    sandbox = builtSandbox();
  }, slow(600_000));
  afterAll(() => {
    if (base) rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  });

  /** One run of `antigravity acp`: initialize, then a session without a sign-in; what it says. */
  async function run(label: string, confine: boolean) {
    const project = join(base, `${label}-project`);
    const home = join(base, `${label}-home`);
    mkdirSync(project, { recursive: true });
    mkdirSync(home, { recursive: true });
    if (confine)
      await grant(sandbox, {
        write: [project, home],
        read: [dirname(program)],
        attributes: [
          ...foldersAbove(project, longPath(homedir())),
          ...foldersAbove(dirname(program), longPath(homedir())),
        ],
      });
    const args = ["acp", "--dangerously-skip-permissions"];
    const [file, argv] = confine ? confined(sandbox, program, args) : [program, args];
    const env = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      TEMP: home,
      TMP: home,
      AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1",
      AGY_CLI_DISABLE_AUTO_UPDATE: "true",
    };
    const child = spawn(file, argv, { cwd: project, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const lines: string[] = [];
    child.stderr.on("data", (d) => lines.push(String(d).trim()));
    const conn = connect(child, {
      onUpdate: () => undefined,
      onRequest: async () => null,
      log: (l) => lines.push(l),
    });
    const timed = <T>(p: Promise<T>, ms: number) =>
      Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(`no answer in ${ms} ms`)), ms))]);
    const result: Record<string, unknown> = { label };
    try {
      const t0 = Date.now();
      const init = await timed(
        conn.request<{ agentInfo?: unknown; authMethods?: unknown }>("initialize", {
          protocolVersion: 1,
          clientCapabilities: { elicitation: { form: {} } },
          clientInfo: { name: "Spaka", version: "1" },
        }),
        30_000,
      );
      result.initialize = { ms: Date.now() - t0, agentInfo: init.agentInfo, authMethods: init.authMethods };
      const t1 = Date.now();
      try {
        const created = await timed(conn.request("session/new", { cwd: project, mcpServers: [] }), 30_000);
        result.sessionNew = { ms: Date.now() - t1, created };
      } catch (e) {
        result.sessionNew = { ms: Date.now() - t1, error: (e as Error).message };
      }
    } catch (e) {
      result.error = (e as Error).message;
    } finally {
      // Unconfined, its helpers too (confined, the launcher's job ends them all).
      if (!confine && child.pid) spawnSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { windowsHide: true });
      conn.close();
      await Promise.race([conn.exited, new Promise((r) => setTimeout(r, 5000))]);
    }
    result.homeFiles = readdirSync(home, { recursive: true }).slice(0, 40);
    result.stderr = lines.join("\n").slice(-3000);
    console.log(`[agy] ${JSON.stringify(result, null, 2)}`);
    return result;
  }

  test(
    "unconfined, then under Spaka's sandbox: it starts and answers ACP",
    async () => {
      const free = await run("unconfined", false);
      const boxed = await run("confined", true);
      expect(free.initialize).toBeTruthy();
      expect(boxed.initialize).toBeTruthy();
    },
    slow(600_000),
  );
});
