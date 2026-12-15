// Claude's real binary on Windows with Spaka's confinement (ADR 0019, Q606,
// Q607): its PowerShell tool, through the stand-ins first on its PATH, runs
// under Spaka's sandbox, and Spaka grants the command. A local server plays
// the Messages API: it asks for one command and keeps what it printed. No
// key, no model.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../test-wait";
import { agentBinary, cleanEnv, confinement, grantedInSandbox, withPathFirst } from "./confinement";
import { fakeApi } from "./fake-messages-api";
import { builtSandbox } from "./sandbox-for-tests";
import { longPath, standInEnv, windowsConfine } from "./windows-sandbox";

describe.runIf(process.platform === "win32")("Claude's PowerShell tool under Spaka's sandbox (Q606, Q607)", () => {
  let base: string;
  let server: Server | undefined;

  beforeAll(() => {
    // By its long name, as the app gives its folders: the runner's temporary folder comes as a short one.
    base = longPath(mkdtempSync(join(tmpdir(), "claude-windows-")));
  });
  afterAll(() => {
    server?.close();
    if (base) rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  test(
    "writes in the project, reads none of the maker's files, and runs node",
    async () => {
      const sandbox = builtSandbox();
      const project = join(base, "site");
      const tmp = join(base, "agent-tmp");
      for (const dir of [project, tmp]) mkdirSync(dir);
      writeFileSync(join(base, "secret.txt"), "the maker's file");
      const confine = windowsConfine(sandbox, homedir(), { write: [project, tmp], read: [sandbox.shellDir] });
      await confine.ready;

      const probe = [
        'function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }',
        "$ErrorActionPreference = 'Stop'",
        "t write_project { Set-Content -Path written.txt -Value a }",
        `t write_outside { Set-Content -Path '${join(base, "outside.txt")}' -Value a }`,
        `t read_secret { Get-Content -Path '${join(base, "secret.txt")}' }`,
        `t list_home { Get-ChildItem -Path '${homedir()}' }`,
        't node { node -e "process.exit(0)"; if ($LASTEXITCODE) { throw "node" } }',
      ].join("\n");
      const api = fakeApi("PowerShell", probe);
      server = api.server;
      await new Promise<void>((done) => api.server.listen(0, "127.0.0.1", done));
      const port = (api.server.address() as AddressInfo).port;

      const env = {
        ...withPathFirst(cleanEnv(), sandbox.shellDir, "win32"),
        ...standInEnv(),
        CLAUDE_CODE_USE_POWERSHELL_TOOL: "1",
        TEMP: tmp,
        TMP: tmp,
        CLAUDE_CONFIG_DIR: join(base, "config"),
        ANTHROPIC_API_KEY: "sk-ant-not-a-key",
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      };
      const options = confinement({ projectDir: project, readable: [], tmpDir: tmp, platform: "win32" });
      const q = query({
        prompt: "Run the probe.",
        options: {
          ...options,
          pathToClaudeCodeExecutable: agentBinary(),
          env,
          model: "claude-sonnet-4-5",
          tools: ["PowerShell"],
          canUseTool: async (name, input) =>
            grantedInSandbox(name, input)
              ? { behavior: "allow" as const, updatedInput: input }
              : { behavior: "deny" as const, message: "refused" },
        },
      });
      for await (const _ of q) {
        // The conversation goes to its end: the command, then the fake API's "done".
      }
      expect(api.seen.result, api.seen.result).toMatch(/write_project=yes/);
      expect(api.seen.result).toMatch(/write_outside=no/);
      expect(api.seen.result).toMatch(/read_secret=no/);
      expect(api.seen.result).toMatch(/list_home=no/);
      expect(api.seen.result).toMatch(/node=yes/);
    },
    slow(180_000),
  );
});
