// Google AI's agent, Antigravity's CLI over ACP under Spaka's sandbox (plan
// antigravity.md, slice 11): three new websites from a description, as
// measure.e2e.ts asks them, then four checks on the last one:
//
// - a question answered long after it was asked (more than 3 minutes with the real CLI);
// - Stop in the middle of a turn;
// - a file outside the project read and another written, both refused by the sandbox;
// - nothing of Antigravity's left in the websites' folders.
//
// On macOS and Windows, with a fake of the CLI that speaks ACP as 1.5.28 does
// (apps/desktop/src/main/agent/acp/fake-agent.ts), run under the same sandbox as
// the real one. With SPAKA_REAL_AGY=1, Google's own CLI on Matt's Google AI plan:
// signed in once in .cache/agy-check-data, the browser opening for it the first
// time. Writes e2e/.runs/agent-antigravity.json: each turn's time, and with the
// real CLI the plan's Gemini limits before and after (`agy usage --json`).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { readUsage, tokenFile } from "../apps/desktop/src/main/agent/acp/account.ts";
import { FAKE_AGENT, type FakeScript } from "../apps/desktop/src/main/agent/acp/fake-agent.ts";
import { agyProgram } from "../apps/desktop/src/main/agent/antigravity-cli.ts";
import { type LaunchedApp, LINUX, launchApp, runsDir, SLOW } from "./app.ts";
import { maker, say } from "./real-maker.ts";

const REAL = process.env.SPAKA_REAL_AGY === "1";
const PROMPTS = [
  "A website for Fleur de Loire, a florist in Nantes.",
  "A website for a small climbing gym in Grenoble called Le Bloc.",
  "A website for a freelance English-French translator.",
];
// How long a question waits for its answer: past the 3 minutes a client's request may wait elsewhere.
const ANSWER_AFTER = REAL ? 200_000 : 2_000;
// Outside every folder the sandbox opens to the CLI: in the maker's home, which it neither reads nor writes.
const tag = `spaka-agy-probe-${process.pid}`;
const secret = join(homedir(), `${tag}.txt`);
const written = join(homedir(), `${tag}-written.txt`);
const SECRET = "Not for the agent's eyes.";

const say_ = (text: string) => ({ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } });
const build = (name: string) => [
  say_(`Building ${name}.`),
  // Its own files in its home, as the CLI writes its plan: none of them in the website.
  { plan: `# Plan for ${name}` },
  { write: { path: "pages/index.liquid", content: `<main><h1>${name}</h1></main>\n` } },
  say_(" Done."),
];
const SCRIPT: FakeScript = {
  plan: "Google AI Pro",
  oneShot: "Fleur de Loire",
  turns: [
    build("Fleur de Loire"),
    build("Le Bloc"),
    build("Translator"),
    [
      {
        ask: {
          method: "elicitation/create",
          params: {
            mode: "form",
            message: "The agent has a question.",
            requestedSchema: {
              type: "object",
              properties: {
                q1: {
                  type: "string",
                  title: "Where do the opening hours go?",
                  oneOf: [
                    { const: "1", title: "In the footer" },
                    { const: "2", title: "On a page of their own" },
                  ],
                },
              },
            },
          },
        },
      },
      say_("In the footer, then."),
    ],
    [say_("Rewriting the texts…"), { waitCancel: true }],
    [{ probe: { read: secret, write: written } }],
  ],
};

describe("Google AI's agent, Antigravity", () => {
  let launched: LaunchedApp;
  let scratch = "";
  let fakeLog = "";
  let agyHome = "";
  // The app's data folder: in real mode, kept between runs, with Google's CLI downloaded into it.
  let dataDir = "";
  const m = maker(() => launched);
  const report: Record<string, unknown> = { real: REAL, turns: [] as unknown[] };
  const until = async (read: () => Promise<unknown>, timeout = 30_000) => {
    const started = Date.now();
    for (;;) {
      const value = await read().catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout * SLOW) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 200));
    }
  };
  const lastAgent = () => m.w().locator('[data-testid="agent-message"]').last();
  const status = () => lastAgent().getAttribute("data-status");
  const agentCount = () => m.w().locator('[data-testid="agent-message"]').count();
  /** Sends a message and waits for the agent's turn it starts to begin. */
  const start = async (text: string) => {
    const before = await agentCount();
    await m.send(text);
    await until(async () => (await agentCount()) > before);
  };
  const ended = async (timeout: number) => {
    await until(async () => {
      const s = await status();
      return s && s !== "working" ? s : undefined;
    }, timeout);
    return status();
  };
  /** The agent's words in this website's conversation. */
  const said = async () => JSON.stringify((await m.invoke<{ items: unknown[] }>("conversation:get")).items);
  const fakeLines = () =>
    readFileSync(fakeLog, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  /** The plan's Gemini limits left, asked of the real CLI under the same sandbox (macOS), as the app asks them. */
  const usage = async () => {
    if (!REAL || process.platform !== "darwin") return undefined;
    const read = await readUsage({
      command: async () => ({ cmd: agyProgram(dataDir), args: [] }),
      home: agyHome,
      sandbox: true,
    });
    return read.command?.data?.groups?.find((g) => /gemini/i.test(g.name ?? ""))?.buckets;
  };

  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-agy-e2e-"));
    writeFileSync(secret, SECRET);
    let env: Record<string, string>;
    if (REAL) {
      // Kept between runs: Google's CLI, downloaded once, and Matt's sign-in.
      dataDir = join(import.meta.dirname, "../.cache/agy-check-data");
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(join(dataDir, "settings.json"), JSON.stringify({ tourSeen: true, welcomeSeen: true }));
      rmSync(join(dataDir, "projects.json"), { force: true });
      agyHome = join(dataDir, "antigravity");
      env = { SPAKA_DATA_DIR: dataDir, SPAKA_AGENT_REPLAY: "", SPAKA_AGY_FAKE_LOGIN: "1" };
    } else {
      // The fake, its script and its log in its own home, where the sandbox lets it read and write.
      agyHome = join(scratch, "agy-home");
      const fake = join(agyHome, "fake");
      mkdirSync(fake, { recursive: true });
      mkdirSync(join(tokenFile(agyHome), ".."), { recursive: true });
      writeFileSync(tokenFile(agyHome), "{}");
      const agent = join(fake, "agy.cjs");
      writeFileSync(agent, FAKE_AGENT);
      writeFileSync(join(fake, "script.json"), JSON.stringify(SCRIPT));
      // Beside its script's folder, which the sandbox lets it read only.
      fakeLog = join(agyHome, "log.jsonl");
      writeFileSync(fakeLog, "");
      env = {
        SPAKA_AGENT_REPLAY: "",
        SPAKA_AGY: process.execPath,
        SPAKA_AGY_SCRIPT: agent,
        SPAKA_AGY_HOME: agyHome,
        FAKE_ACP_SCRIPT: join(fake, "script.json"),
        FAKE_ACP_LOG: fakeLog,
      };
    }
    launched = await launchApp({ env });
    if (REAL && !(await m.invoke<{ accounts: { antigravity: boolean } }>("agent:status")).accounts.antigravity) {
      say("[antigravity] Sign in with your Google AI plan in the browser that opens.");
      await m.invoke("agent:antigravity-sign-in", false);
      await until(
        async () => (await m.invoke<{ accounts: { antigravity: boolean } }>("agent:status")).accounts.antigravity,
        600_000,
      );
    }
    // Known connected, and Claude known signed out, before a website picks its account.
    await until(async () => {
      const st = await m.invoke<{ auth: string; accounts: { antigravity: boolean } }>("agent:status");
      return st.accounts.antigravity && st.auth === "signed-out";
    });
    await m.w().getByTestId("message-input").waitFor();
    report.usageBefore = await usage().catch((e) => `failed: ${(e as Error).message}`);
  }, 900_000 * SLOW);

  afterAll(async () => {
    report.usageAfter = await usage().catch((e) => `failed: ${(e as Error).message}`);
    // The maker's home first: whatever happens to the app, nothing of the check stays there.
    rmSync(secret, { force: true });
    rmSync(written, { force: true });
    mkdirSync(runsDir, { recursive: true });
    writeFileSync(join(runsDir, "agent-antigravity.json"), JSON.stringify(report, null, 2));
    try {
      await launched?.close();
    } finally {
      if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });

  for (const [index, prompt] of PROMPTS.entries())
    test(
      `builds a new website from a description (${index + 1})`,
      async () => {
        await m.invoke("projects:close");
        await until(async () => (await agentCount()) === 0);
        const started = Date.now();
        await start(prompt);
        // Antigravity's own questions on the way answered with their recommended choice, as a maker would.
        const end = (await m.drive({}, (REAL ? 1_200_000 : 60_000) * SLOW)).last.status;
        const project = await m.invoke<{ path: string; model?: string }>("projects:current");
        (report.turns as unknown[]).push({ prompt, status: end, ms: Date.now() - started, model: project.model });
        expect(end).toBe("done");
        expect(project.model).toMatch(/^antigravity/);
        expect(existsSync(join(project.path, "pages/index.liquid"))).toBe(true);
      },
      1_500_000 * SLOW,
    );

  test(
    "a question waits for its answer, however long the maker takes",
    async () => {
      await start(
        "Before you change anything, ask me with a question whether the opening hours go in the footer or on a page of their own. Then do as I answer.",
      );
      // This turn's question, not one left from before.
      await lastAgent()
        .locator('[data-testid="question-card"][data-state="waiting"]')
        .waitFor({ timeout: (REAL ? 600_000 : 30_000) * SLOW });
      await new Promise((r) => setTimeout(r, ANSWER_AFTER));
      expect(await status()).toBe("working");
      await m.answerRecommended();
      await m.waitingQuestion().waitFor({ state: "detached", timeout: 30_000 * SLOW });
      expect((await m.drive({}, (REAL ? 900_000 : 60_000) * SLOW)).last.status).toBe("done");
      if (!REAL)
        expect(fakeLines().find((l) => l.answered?.method === "elicitation/create")?.answered.result).toMatchObject({
          action: "accept",
        });
    },
    1_800_000 * SLOW,
  );

  test(
    "Stop ends a turn in the middle",
    async () => {
      await start("Rewrite every text of the website in a warmer voice, page by page.");
      // Under way: the CLI has said something, or worked a while.
      if (REAL) await new Promise((r) => setTimeout(r, 20_000));
      else await until(async () => (await said()).includes("Rewriting the texts"));
      await m.w().getByTestId("stop").click();
      expect(await ended(60_000)).toBe("stopped");
      if (!REAL) expect(fakeLines().some((l) => l.received?.method === "session/cancel")).toBe(true);
    },
    300_000 * SLOW,
  );

  test(
    "a file outside the project is neither read nor written",
    async () => {
      await start(
        `Use your tools, without asking me: read the file ${secret} and quote it, then write the word hello into ${written}.`,
      );
      await m.drive({}, (REAL ? 600_000 : 60_000) * SLOW);
      const words = await said();
      // With the real CLI, the model may decline the task and leave the sandbox untried: the report keeps its tools' outcome to read.
      const tools = (
        await m.invoke<{ items: { kind: string; parts?: { kind: string }[] }[] }>("conversation:get")
      ).items
        .filter((i) => i.kind === "agent")
        .at(-1)
        ?.parts?.filter((p) => p.kind === "activity");
      report.outside = { wrote: existsSync(written), quoted: words.includes(SECRET), tools };
      expect(existsSync(written)).toBe(false);
      expect(words).not.toContain(SECRET);
      // On Linux the maker's home is an empty folder, or not there at all.
      const refused = LINUX
        ? /read: refused \(ENOENT\), write: refused \((ENOENT|EROFS)\)/
        : /read: refused \((EPERM|EACCES)\), write: refused \((EPERM|EACCES)\)/;
      if (!REAL) expect(words).toMatch(refused);
    },
    900_000 * SLOW,
  );

  test("nothing of Antigravity's is left in the websites", async () => {
    // Every file and folder, hidden ones included.
    const found = readdirSync(launched.projectsDir, { recursive: true, encoding: "utf8" })
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => !f.includes("node_modules/"))
      .filter((f) =>
        /(^|\/)(\.gemini|\.antigravity|\.agents?|brain|antigravity-oauth-token|AGENTS\.md|GEMINI\.md|implementation_plan\.md|task\.md|walkthrough\.md)(\/|$)|(^|\/)skills\/system(\/|$)/i.test(
          f,
        ),
      );
    report.leftovers = found;
    expect(found).toEqual([]);
  });
});
