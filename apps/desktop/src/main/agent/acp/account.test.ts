import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { builtSandbox } from "../sandbox-for-tests";
import { windowsConfine } from "../windows-sandbox";
import { AgyAccount, besideHome, readUsage, tokenFile, usageReset } from "./account";
import { FAKE_AGENT, type FakeScript, type FakeStep } from "./fake-agent";
import { agyChoices } from "./models";

let dir: string;
let home: string;
let agentFile: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-agy-account-"));
  home = join(dir, "home");
  agentFile = join(dir, "fake-agent.cjs");
  writeFileSync(agentFile, FAKE_AGENT);
  process.env.FAKE_ACP_SCRIPT = join(dir, "script.json");
  process.env.FAKE_ACP_LOG = join(dir, "agent.log");
  writeFileSync(join(dir, "agent.log"), "");
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const account = (changed = () => {}) =>
  new AgyAccount({
    home,
    command: async () => ({ cmd: process.execPath, args: [agentFile] }),
    sandbox: false,
    changed,
  });

// As `agy usage --json` printed it on Matt's Google AI Pro plan (CLI 1.5.28, slice 11), the Gemini models' five hours used up.
const bucket = (id: string, window: string, left: number, reset?: string) => ({
  id,
  name: window === "weekly" ? "Weekly Limit Remaining" : "Five Hour Limit Remaining",
  window,
  remaining_fraction: left,
  ...(reset ? { reset_time: reset } : {}),
});
const usage = (geminiWeekly: number, gemini5h: number, claude5h = 1) => ({
  conversation_id: "",
  status: "SUCCESS",
  command: {
    name: "usage",
    data: {
      groups: [
        {
          name: "Gemini Models",
          buckets: [
            bucket("gemini-weekly", "weekly", geminiWeekly, "2026-12-17T16:46:09Z"),
            bucket("gemini-5h", "5h", gemini5h, "2026-12-10T21:46:00Z"),
          ],
        },
        {
          name: "Claude and GPT models",
          buckets: [bucket("3p-weekly", "weekly", 1), bucket("3p-5h", "5h", claude5h, "2026-12-12T10:00:00Z")],
        },
      ],
    },
  },
});
const USAGE = usage(0.92, 0);
/** How many times the fake was run for its usage. */
const usageRuns = () =>
  readFileSync(process.env.FAKE_ACP_LOG as string, "utf8")
    .split("\n")
    .filter((l) => l.includes('"start"') && l.includes('"usage"')).length;

test("connected when the CLI's token is in Spaka's place for it; its plan kept across launches, forgotten when signed out", () => {
  const a = account();
  expect(a.connected()).toBe(false);
  mkdirSync(join(home, ".gemini", "antigravity-cli"), { recursive: true });
  writeFileSync(tokenFile(home), "{}");
  expect(a.connected()).toBe(true);
  a.notePlan("Google AI Pro");
  expect(account().status()).toMatchObject({ plan: "Google AI Pro", signingIn: false });
  a.forget();
  expect(account().status().plan).toBeUndefined();
});

test("when the quota comes back, from agy usage: the latest of the Gemini models' limits with nothing left; none empty is not used up", () => {
  expect(usageReset(USAGE)).toEqual({ usedUp: true, until: Date.parse("2026-12-10T21:46:00Z") });
  expect(usageReset(usage(0, 0))).toEqual({ usedUp: true, until: Date.parse("2026-12-17T16:46:09Z") });
  // The Claude group's limit empty is not the Gemini models'.
  expect(usageReset(usage(0.92, 0.4, 0))).toEqual({ usedUp: false });
  expect(usageReset({})).toEqual({ usedUp: true });
  // A crumb left counts as nothing.
  expect(usageReset(usage(0.92, 0.0002))).toEqual({ usedUp: true, until: Date.parse("2026-12-10T21:46:00Z") });
});

test("a limit the CLI prints with no fraction (a field holding nothing is left out) is used up, if it has a reset time", () => {
  const omitted = usage(0.92, 0);
  const five = omitted.command.data.groups[0]?.buckets[1] as { remaining_fraction?: number };
  delete five.remaining_fraction;
  expect(usageReset(omitted)).toEqual({ usedUp: true, until: Date.parse("2026-12-10T21:46:00Z") });
  // Neither a fraction nor a time: untouched, as the CLI prints a limit nothing used.
  const untouched = usage(0.92, 0.5);
  const b = untouched.command.data.groups[0]?.buckets[1] as { remaining_fraction?: number; reset_time?: string };
  delete b.remaining_fraction;
  delete b.reset_time;
  expect(usageReset(untouched)).toEqual({ usedUp: false });
});

test("agy usage's JSON is its last line that is one: a notice printed before it is not", async () => {
  const notice = join(dir, "notice-agy.cjs");
  writeFileSync(
    notice,
    `process.stdout.write("A new version is out.\\n" + ${JSON.stringify(JSON.stringify(USAGE))} + "\\n");`,
  );
  mkdirSync(home, { recursive: true });
  const read = await readUsage({
    command: async () => ({ cmd: process.execPath, args: [notice] }),
    home,
    sandbox: false,
  });
  expect(usageReset(read)).toEqual({ usedUp: true, until: Date.parse("2026-12-10T21:46:00Z") });
});

test("the quota used up: its return time asked of the CLI's usage, no model's turn; kept until then", async () => {
  const script: FakeScript = { usage: USAGE, turns: [] };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  let changes = 0;
  const a = account(() => changes++);
  // Two websites meeting it at once: one usage asked.
  const [one, two] = await Promise.all([a.quotaUsedUp(), a.quotaUsedUp()]);
  expect([one, two]).toEqual([true, true]);
  expect(usageRuns()).toBe(1);
  expect(readFileSync(process.env.FAKE_ACP_LOG as string, "utf8")).not.toContain('"session/new"');
  expect(a.status()).toMatchObject({ quotaUntil: Date.parse("2026-12-10T21:46:00Z") });
  expect(account().status().quotaUntil).toBe(Date.parse("2026-12-10T21:46:00Z"));
  expect(changes).toBeGreaterThan(0);
  a.clearQuota();
  expect(a.status().quotaUntil).toBeUndefined();
});

test("agy usage with every limit left: not used up, no time kept", async () => {
  const script: FakeScript = { usage: usage(0.92, 0.4), turns: [] };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  const a = account();
  expect(await a.quotaUsedUp()).toBe(false);
  expect(a.status().quotaUntil).toBeUndefined();
});

test("the download's progress reaches the screens four times a second at most, and at its end", async () => {
  let changes = 0;
  const a = new AgyAccount({
    home,
    command: async (progress) => {
      for (let i = 1; i <= 1000; i++) progress({ received: i, total: 1000 });
      return { cmd: "agy", args: [] };
    },
    sandbox: false,
    changed: () => changes++,
  });
  await a.command();
  // The first, the last, and the end of the download.
  expect(changes).toBeLessThanOrEqual(3);
  expect(a.status().download).toBeUndefined();
});

test("its models (Q797): Neon by default, Carbon at three efforts", () => {
  const choices = agyChoices();
  expect(choices.map((c) => c.id)).toEqual([
    "antigravity/gemini-4-neon",
    "antigravity/gemini-4-carbon",
    "antigravity/gemini-4-hydrogen",
  ]);
  expect(choices.find((c) => c.default)?.id).toBe("antigravity/gemini-4-neon");
  expect(choices.find((c) => c.id.endsWith("carbon"))?.efforts).toEqual(["low", "medium", "high"]);
});

test("signing out forgets the token and the plan, even when the CLI cannot run", async () => {
  mkdirSync(join(home, ".gemini", "antigravity-cli"), { recursive: true });
  writeFileSync(tokenFile(home), "{}");
  const a = new AgyAccount({
    home,
    command: async () => ({ cmd: join(dir, "no-such-agy"), args: [] }),
    sandbox: false,
    changed: () => {},
  });
  a.notePlan("Google AI Pro");
  await a.signOut();
  expect(a.connected()).toBe(false);
  expect(a.status().plan).toBeUndefined();
});

test("a usage begun before a sign-out keeps nothing of what it says", async () => {
  const script: FakeScript = { usage: USAGE, turns: [] };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  const a = account();
  const asked = a.quotaUsedUp();
  a.forget();
  expect(await asked).toBe(false);
  expect(a.status()).not.toHaveProperty("plan");
  expect(a.status()).not.toHaveProperty("quotaUntil");
});

test("a usage begun before a sign-out is not shared with the next sign-in's quota", async () => {
  const script: FakeScript = { usage: USAGE, turns: [] };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  const a = account();
  const before = a.quotaUsedUp();
  a.forget();
  const after = a.quotaUsedUp();
  expect(after).not.toBe(before);
  expect(await before).toBe(false);
  expect(await after).toBe(true);
  expect(a.status().quotaUntil).toBe(Date.parse("Dec 10, 2026 21:46 UTC"));
});

test("a website's name, asked of the CLI in an empty folder of its own, with Spaka's instructions, Hydrogen at low effort (Q799)", async () => {
  const script: FakeScript = {
    turns: [
      [{ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "La Fournée de Léa" } } }],
    ],
  };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  const name = await account().name("gemini-4-hydrogen", "Name it.", "Ma boulangerie à Lyon", 30_000);
  expect(name).toBe("La Fournée de Léa");
  const received = readFileSync(process.env.FAKE_ACP_LOG as string, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l))
    .flatMap((l) => (l.received ? [l.received] : []));
  expect(received.find((r) => r.method === "session/new")?.params).toEqual({
    cwd: expect.stringContaining(join(besideHome(home, "runs", "names"), "run-")),
    mcpServers: [],
    _meta: { antigravity: { systemPrompt: { append: "Name it." } } },
  });
  expect(received.filter((r) => r.method === "session/set_config_option").map((r) => r.params.value)).toEqual([
    "gemini-4-hydrogen",
    "low",
  ]);
  expect(received.find((r) => r.method === "session/prompt")?.params.prompt).toEqual([
    { type: "text", text: "Ma boulangerie à Lyon" },
  ]);
});

const chunk = (text: string): FakeStep => ({
  update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } },
});

test("a name is what the CLI says after its last tool call, in a folder of its own removed afterward", async () => {
  const script: FakeScript = {
    turns: [
      [
        chunk("Let me look at the folder."),
        { update: { sessionUpdate: "tool_call", toolCallId: "t1", title: "list_dir", kind: "read" } },
        { write: { path: "AGENTS.md", content: "left behind" } },
        chunk("La Fournée de Léa"),
      ],
    ],
  };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  expect(await account().name("gemini-4-hydrogen", "", "Une boulangerie", 30_000)).toBe("La Fournée de Léa");
  expect(readdirSync(besideHome(home, "runs", "names"))).toEqual([]);
});

test("a turn cut short gives no name; nor does a CLI not downloaded yet", async () => {
  writeFileSync(
    process.env.FAKE_ACP_SCRIPT as string,
    JSON.stringify({ turns: [[chunk("La Fournée"), { stop: "max_tokens" }]] } satisfies FakeScript),
  );
  expect(await account().name("gemini-4-hydrogen", "", "Une boulangerie", 30_000)).toBe("");
  const absent = new AgyAccount({
    home,
    command: async () => ({ cmd: process.execPath, args: [agentFile] }),
    sandbox: false,
    installed: () => false,
    changed: () => {},
  });
  await expect(absent.name("gemini-4-hydrogen", "", "Une boulangerie", 30_000)).rejects.toThrow("not downloaded");
});

test("a run's folder left by an app that quit is swept by the next run; one going on now is not", async () => {
  writeFileSync(
    process.env.FAKE_ACP_SCRIPT as string,
    JSON.stringify({ turns: [[chunk("La Fournée")]] } satisfies FakeScript),
  );
  const names = besideHome(home, "runs", "names");
  mkdirSync(join(names, "run-old"), { recursive: true });
  mkdirSync(join(names, "run-now"), { recursive: true });
  const long = new Date(Date.now() - 60 * 60_000);
  utimesSync(join(names, "run-old"), long, long);
  await account().name("gemini-4-hydrogen", "", "Une boulangerie", 30_000);
  expect(readdirSync(names)).toEqual(["run-now"]);
});

test("past its time while the CLI was fetched: no CLI started afterward, its folder gone", async () => {
  writeFileSync(
    process.env.FAKE_ACP_SCRIPT as string,
    JSON.stringify({ turns: [[chunk("Trop tard")]] } satisfies FakeScript),
  );
  const slow = new AgyAccount({
    home,
    command: () => new Promise((r) => setTimeout(() => r({ cmd: process.execPath, args: [agentFile] }), 150)),
    sandbox: false,
    changed: () => {},
  });
  await expect(slow.name("gemini-4-hydrogen", "", "Une boulangerie", 20)).rejects.toThrow("took too long");
  await new Promise((r) => setTimeout(r, 400));
  expect(readFileSync(process.env.FAKE_ACP_LOG as string, "utf8")).toBe("");
  expect(readdirSync(besideHome(home, "runs", "names"))).toEqual([]);
});

test("Spaka's own file for the account is beside the CLI's home, out of its reach", () => {
  account().notePlan("Google AI Pro");
  expect(JSON.parse(readFileSync(join(dir, "home-account.json"), "utf8"))).toEqual({ plan: "Google AI Pro" });
  expect(existsSync(join(home, "spaka-account.json"))).toBe(false);
});

// Making a link needs rights Windows gives few.
test.skipIf(process.platform === "win32")(
  "a token a link in the home leads to is not the account's, and signing out leaves it",
  async () => {
    const makers = join(dir, "makers-gemini");
    mkdirSync(join(makers, "antigravity-cli"), { recursive: true });
    writeFileSync(join(makers, "antigravity-cli", "antigravity-oauth-token"), "{}");
    mkdirSync(home, { recursive: true });
    symlinkSync(makers, join(home, ".gemini"));
    const a = account();
    expect(a.connected()).toBe(false);
    await a.signOut();
    expect(existsSync(join(makers, "antigravity-cli", "antigravity-oauth-token"))).toBe(true);
  },
);

// Slice 9: on Windows, a website's name asked of the CLI under Spaka's restricted
// token (ADR 0019): its ACP over the launcher's pipes, its run's folder and its home granted.
test.runIf(process.platform === "win32")(
  "on Windows, a name is asked of the CLI under Spaka's sandbox",
  async () => {
    writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify({ turns: [[chunk("Chez Léa")]] }));
    mkdirSync(home, { recursive: true });
    // Its log where it may write: its home.
    process.env.FAKE_ACP_LOG = join(home, "agent.log");
    const a = new AgyAccount({
      home,
      command: async () => ({ cmd: process.execPath, args: [agentFile], readable: [dir] }),
      sandbox: true,
      windows: { confine: windowsConfine(builtSandbox(), homedir(), {}, "antigravity"), tmp: join(dir, "tmp") },
      changed: () => {},
    });
    expect(await a.name("gemini-4-hydrogen", "Name it.", "Ma boulangerie", 60_000)).toBe("Chez Léa");
  },
  120_000,
);

// The quota, asked of `agy usage --json` under the same restricted token, its home granted.
test.runIf(process.platform === "win32")(
  "on Windows, the quota is asked of the CLI under Spaka's sandbox",
  async () => {
    writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify({ usage: USAGE, turns: [] }));
    mkdirSync(home, { recursive: true });
    process.env.FAKE_ACP_LOG = join(home, "agent.log");
    const a = new AgyAccount({
      home,
      command: async () => ({ cmd: process.execPath, args: [agentFile], readable: [dir] }),
      sandbox: true,
      windows: { confine: windowsConfine(builtSandbox(), homedir(), {}, "antigravity"), tmp: join(dir, "tmp") },
      changed: () => {},
    });
    expect(await a.quotaUsedUp()).toBe(true);
    expect(a.status().quotaUntil).toBe(Date.parse("2026-12-10T21:46:00Z"));
  },
  120_000,
);
