// How much the agent's fixed context weighs, for the prompt-size spike
// (Q788, docs/spikes/prompt-size.md): the instructions per family and per section,
// the skills' listing, and the tools' definitions. Opt-in, since it measures
// rather than checks:
//
//   SPAKA_PROMPT_SIZE=1 pnpm exec vitest run src/main/agent/prompt-size.test.ts
//
// With SPAKA_PROMPT_SIZE_CLAUDE=1 it also captures the first request the
// real Claude binary sends, against a fake endpoint on this computer (no
// account, nothing leaves it): the system prompt, every tool as the binary
// declares it, and the first message. SPAKA_PROMPT_SIZE_OUT=<file> writes
// the numbers as JSON. Tokens are estimated at 3.8 characters each (no
// tokenizer here); the real counts come from the runs' usage.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { type CanUseTool, query } from "@anthropic-ai/claude-agent-sdk";
import { expect, test } from "vitest";
import { Skills } from "../skills/skills";
import { slow } from "../test-wait";
import { agentBinary, cleanEnv, confinement, shellToolFor } from "./confinement";
import { instructionsFor, type SkillListing, SPAKA_INSTRUCTIONS } from "./instructions";
import { piAskTool, piFileTools, piPlanTool, piSpakaTools } from "./pi/tools";
import { claudeExtras } from "./preview-tool";
import { ASK_TOOL, PLAN_TOOL } from "./questions";
import type { AgentKit } from "./runner";
import { type SpakaTools, spakaTools } from "./spaka-tools";

const measure = test.skipIf(!process.env.SPAKA_PROMPT_SIZE);
const tokens = (chars: number) => Math.round(chars / 3.8);
const skillsDir = join(import.meta.dirname, "../../../skills");

/** Every tool function a stub: the definitions are what is measured. */
const stubTools = (): SpakaTools => {
  const kit = { get: () => "daisyui" as const, set: async () => "" };
  return new Proxy({} as SpakaTools, {
    get: (_t, name) => (name === "kit" ? kit : async () => undefined),
  });
};

/** Splits the instructions at their top-level headings: the first block is the preamble. */
function sections(text: string): { name: string; chars: number }[] {
  const out: { name: string; chars: number }[] = [];
  const parts = text.split(/\n(?=# )/);
  for (const part of parts) {
    const name = /^# (.+)/.exec(part)?.[1] ?? "(preamble)";
    out.push({ name, chars: part.length });
  }
  return out;
}

function skillListing(): SkillListing[] {
  return new Skills(skillsDir, join(tmpdir(), "no-app-skills"))
    .list()
    .map((s) => ({ name: s.name, description: s.description, file: `/skills/spaka/skills/${s.name}/SKILL.md` }));
}

/** The fixed part of a Pi request: the instructions, and each tool as name, description and JSON schema. */
function piRequest(family: "openai" | "gemini") {
  const root = mkdtempSync(join(tmpdir(), "prompt-size-"));
  try {
    const tools = [
      ...piFileTools({
        root,
        readable: [],
        family,
        shell: { place: { projectDir: root, readable: [] }, env: () => ({}) },
        search: async () => "",
      }),
      ...piSpakaTools(spakaTools(stubTools())),
      piAskTool(async () => undefined),
      piPlanTool(async () => undefined),
    ];
    return tools.map((t) => ({
      name: t.name,
      chars: JSON.stringify({ name: t.name, description: t.description, parameters: t.parameters }).length,
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

type Captured = { system: string; tools: { name: string; chars: number }[]; messages: number; firstMessage: string };

/** The first request of the real binary, as Spaka starts it, caught by a fake endpoint answering 400. */
async function claudeRequest(): Promise<Captured> {
  const canUseTool: CanUseTool = async (_name, input) => ({ behavior: "allow", updatedInput: input });
  const bodies: Record<string, unknown>[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => {
      body += c;
    });
    req.on("end", () => {
      try {
        bodies.push(JSON.parse(body));
      } catch {}
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "measured" } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as AddressInfo).port;
  const config = mkdtempSync(join(tmpdir(), "prompt-size-config-"));
  const project = mkdtempSync(join(tmpdir(), "prompt-size-project-"));
  const skillsOut = mkdtempSync(join(tmpdir(), "prompt-size-skills-"));
  try {
    const skills = new Skills(skillsDir, join(config, "app-skills")).assemble(project, skillsOut);
    const checks = { afterTool: () => undefined, beforeStop: () => undefined } as unknown as AgentKit["checks"];
    const extra = claudeExtras({ tools: stubTools(), checks } as AgentKit);
    const q = query({
      prompt: "Make a website for a bakery.",
      options: {
        // As the session confines it (session.ts): the sandbox and the permissions change some tools' descriptions.
        ...confinement({ projectDir: project, readable: [], skillsDir: skillsOut }),
        pathToClaudeCodeExecutable: agentBinary(),
        env: {
          ...cleanEnv(),
          CLAUDE_CONFIG_DIR: config,
          ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
          ANTHROPIC_API_KEY: "sk-ant-measure-only",
          // No telemetry nor flags fetched: only the request to the fake endpoint.
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        },
        systemPrompt: { type: "custom", prompt: instructionsFor("short"), snapshot: false } as never,
        tools: [
          "Read",
          "Write",
          "Edit",
          "Glob",
          "Grep",
          shellToolFor(),
          "WebSearch",
          "WebFetch",
          ASK_TOOL,
          PLAN_TOOL,
          "Skill",
        ],
        skills: skills.enabled,
        plugins: skills.plugins,
        mcpServers: extra.mcpServers,
        allowedTools: extra.allowedTools,
        toolConfig: { askUserQuestion: { previewFormat: "markdown" } },
        // Without it the binary leaves AskUserQuestion and ExitPlanMode out; never called here.
        canUseTool,
        maxTurns: 1,
      } as never,
    });
    try {
      for await (const _ of q) if (bodies.some(isMain)) break;
    } catch {}
    const main = bodies.find(isMain);
    if (!main) throw new Error(`No request of the agent's caught (${bodies.length} requests).`);
    const system = Array.isArray(main.system)
      ? (main.system as { text: string }[]).map((b) => b.text).join("\n")
      : String(main.system);
    const tools = (main.tools as { name: string }[]).map((t) => ({ name: t.name, chars: JSON.stringify(t).length }));
    const messages = JSON.stringify(main.messages);
    return { system, tools, messages: messages.length, firstMessage: messages };
  } finally {
    server.close();
    for (const dir of [config, project, skillsOut]) rmSync(dir, { recursive: true, force: true });
    // The binary's sandbox keeps a folder per project in /private/tmp/claude-<uid> on macOS.
    // Only there: confinement() turns the sandbox on on macOS alone.
    const sandboxTmp = `/private/tmp/claude-${process.getuid?.()}`;
    const named = basename(project).replace(/[^a-zA-Z0-9]/g, "-");
    if (process.platform === "darwin" && existsSync(sandboxTmp))
      for (const name of readdirSync(sandboxTmp))
        if (name.endsWith(named)) rmSync(join(sandboxTmp, name), { recursive: true, force: true });
  }
}

const isMain = (b: Record<string, unknown>) => JSON.stringify(b.system ?? "").includes("You are the agent of Spaka");

const row = (name: string, chars: number) => `| ${name} | ${chars} | ${tokens(chars)} |`;

measure(
  "the agent's fixed context, measured",
  async () => {
    const listing = skillListing();
    const families = {
      claude: instructionsFor("short"),
      openai: instructionsFor("short", "openai", listing),
      gemini: instructionsFor("short", "gemini", listing),
    };
    const out: Record<string, unknown> = {
      instructions: Object.fromEntries(Object.entries(families).map(([f, t]) => [f, t.length])),
      sections: sections(families.claude),
      spakaInstructions: SPAKA_INSTRUCTIONS.length,
    };
    const lines = ["## Instructions per family", "", "| Family | Chars | ~Tokens |", "|---|---|---|"];
    for (const [f, t] of Object.entries(families)) lines.push(row(f, t.length));
    lines.push("", "## Sections (Claude)", "", "| Section | Chars | ~Tokens |", "|---|---|---|");
    for (const s of sections(families.claude)) lines.push(row(s.name, s.chars));
    for (const family of ["openai", "gemini"] as const) {
      const tools = piRequest(family);
      const total = tools.reduce((n, t) => n + t.chars, 0);
      out[`${family}Tools`] = { total, tools };
      lines.push("", `## Pi tools (${family}): ${total} chars, ~${tokens(total)} tokens`, "");
      lines.push("| Tool | Chars | ~Tokens |", "|---|---|---|");
      for (const t of [...tools].sort((a, b) => b.chars - a.chars)) lines.push(row(t.name, t.chars));
    }
    if (process.env.SPAKA_PROMPT_SIZE_OUT) mkdirSync(dirname(process.env.SPAKA_PROMPT_SIZE_OUT), { recursive: true });
    if (process.env.SPAKA_PROMPT_SIZE_CLAUDE) {
      const caught = await claudeRequest();
      const total = caught.tools.reduce((n, t) => n + t.chars, 0);
      out.claudeRequest = {
        system: caught.system.length,
        tools: caught.tools,
        toolsTotal: total,
        messages: caught.messages,
      };
      lines.push(
        "",
        `## Claude's first request: system ${caught.system.length} chars (~${tokens(caught.system.length)}), tools ${total} chars (~${tokens(total)}), messages ${caught.messages} chars (~${tokens(caught.messages)})`,
        "",
        "| Tool | Chars | ~Tokens |",
        "|---|---|---|",
      );
      for (const t of [...caught.tools].sort((a, b) => b.chars - a.chars)) lines.push(row(t.name, t.chars));
      if (process.env.SPAKA_PROMPT_SIZE_OUT)
        writeFileSync(`${process.env.SPAKA_PROMPT_SIZE_OUT}.first-message.json`, caught.firstMessage);
    }
    if (process.env.SPAKA_PROMPT_SIZE_OUT)
      writeFileSync(process.env.SPAKA_PROMPT_SIZE_OUT, JSON.stringify(out, null, 2));
    process.stdout.write(`${lines.join("\n")}\n`);
    expect(families.claude.length).toBeGreaterThan(0);
  },
  slow(120_000),
);
