import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { AgyAccount, tokenFile, usageReset } from "./account";
import { FAKE_AGENT, type FakeScript } from "./fake-agent";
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

// As `/usage` answered on Matt's Google AI Pro plan (spike 6).
const USAGE = `### Session Usage
- **Session total:** data not available yet

### Quota Limits
- **Gemini Models**
  *(Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen)*
  - **Weekly Limit Remaining:** 92% remaining (resets Dec 17, 2026, 16:46 UTC)
  - **Five Hour Limit Remaining:** 0% remaining (resets Dec 10, 2026, 21:46 UTC)
- **Claude and GPT models**
  *(Models within this group: Claude Opus 5.5, Claude Sonnet 5.5)*
  - **Weekly Limit Remaining:** 0% remaining (resets Dec 12, 2026, 10:00 UTC)`;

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

test("when the quota comes back, from /usage: the Gemini models' limit at 0%, else their first reset", () => {
  expect(usageReset(USAGE)).toBe(Date.parse("Dec 10, 2026 21:46 UTC"));
  expect(usageReset(USAGE.replace("0% remaining (resets Dec 10", "40% remaining (resets Dec 10"))).toBe(
    Date.parse("Dec 10, 2026 21:46 UTC"),
  );
  expect(usageReset(USAGE.replaceAll("0% remaining", "10% remaining").replace("92%", "0%"))).toBe(
    Date.parse("Dec 17, 2026 16:46 UTC"),
  );
  expect(usageReset("nothing")).toBeUndefined();
});

test("the quota used up: its return time asked of the CLI's /usage, in a session of its own; kept until then", async () => {
  const script: FakeScript = {
    plan: "Google AI Pro",
    turns: [[{ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: USAGE } } }]],
  };
  writeFileSync(process.env.FAKE_ACP_SCRIPT as string, JSON.stringify(script));
  let changes = 0;
  const a = account(() => changes++);
  await a.quotaUsedUp();
  expect(a.status()).toMatchObject({ quotaUntil: Date.parse("Dec 10, 2026 21:46 UTC"), plan: "Google AI Pro" });
  expect(a.quotaBack(Date.parse("Dec 10, 2026 21:00 UTC"))).toBe(false);
  expect(a.quotaBack(Date.parse("Dec 10, 2026 22:00 UTC"))).toBe(true);
  expect(changes).toBeGreaterThan(0);
  a.clearQuota();
  expect(a.status().quotaUntil).toBeUndefined();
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
