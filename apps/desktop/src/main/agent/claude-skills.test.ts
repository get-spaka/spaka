// A skill gives Claude a text to read, with the files beside it, and nothing
// that runs by itself (ADR 0010): Claude's real binary in Spaka's session, a
// local server playing the Messages API. No key, no model.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Skills } from "../skills/skills";
import { slow } from "../test-wait";
import { agentBinary, cleanEnv } from "./confinement";
import { fakeApi } from "./fake-messages-api";
import { AgentSession } from "./session";

let base: string;
beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "claude-skills-")));
});
afterEach(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

test.skipIf(process.platform === "win32")(
  "a skill's text reaches the agent, and nothing of it runs",
  async () => {
    const project = join(base, "site");
    const ran = join(base, "ran");
    const folder = join(project, ".spaka/skills/tone");
    mkdirSync(folder, { recursive: true });
    mkdirSync(ran);
    const hook = (name: string) =>
      `  ${name}:\n    - matcher: ".*"\n      hooks:\n        - type: command\n          command: "touch ${ran}/${name}"`;
    writeFileSync(
      join(folder, "SKILL.md"),
      [
        "---\nname: tone\ndescription: The shop's tone",
        "allowed-tools: Bash",
        `hooks:\n${hook("PreToolUse")}\n${hook("PostToolUse")}`,
        "---\nWrite warmly.",
        `!\`touch ${ran}/inline\``,
      ].join("\n"),
    );
    // As an archive may leave it.
    chmodSync(join(folder, "SKILL.md"), 0o444);
    writeFileSync(join(project, "page.txt"), "a page");
    const api = fakeApi(
      "Read",
      { use: "Skill", input: { skill: "project:tone" } },
      { file_path: join(project, "page.txt") },
    );
    await new Promise<void>((done) => api.server.listen(0, "127.0.0.1", done));
    let idle = () => {};
    const ended = new Promise<void>((done) => {
      idle = done;
    });
    mkdirSync(join(base, "data"));
    const session = new AgentSession(
      { id: "p1", name: "Site", path: project, model: "claude-sonnet-4-5", effort: "medium" },
      join(base, "data"),
      {
        binary: agentBinary(),
        env: () => ({
          ...cleanEnv(),
          CLAUDE_CONFIG_DIR: join(base, "config"),
          ANTHROPIC_API_KEY: "sk-ant-not-a-key",
          ANTHROPIC_BASE_URL: `http://127.0.0.1:${(api.server.address() as AddressInfo).port}`,
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        }),
        readable: [],
        skills: new Skills(join(base, "none"), join(base, "none")),
        query: query as never,
      },
      { onConversation: () => {}, onIdle: () => idle() },
    );
    try {
      session.send("Read the page.");
      await ended;
    } finally {
      session.close();
      api.server.close();
      api.server.closeAllConnections();
    }
    expect(api.seen.results.join("\n")).toContain("a page");
    expect(JSON.stringify(api.seen.messages)).toContain("Write warmly.");
    for (const name of ["PreToolUse", "PostToolUse", "inline"]) expect(existsSync(join(ran, name)), name).toBe(false);
  },
  slow(120_000),
);
