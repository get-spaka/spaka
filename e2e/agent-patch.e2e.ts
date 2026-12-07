// The apply_patch trial (docs/spikes/apply-patch.md): GPT-6.2 Sol in Spaka's
// own harness builds the same websites, then changes them twice, once with
// Write and Edit and once with apply_patch (SPAKA_PI_APPLY_PATCH=1). Each
// turn's time and cost, the writing calls that failed, how the files grew,
// how often the preview showed a file while it was written, and pictures of
// each home page are kept to set side by side. Opt-in, with a real OpenAI:
//
//   SPAKA_REAL_PATCH=1, with OPENAI_API_KEY set in the terminal or in the
//     repository's .env (never printed);
//   SPAKA_PATCH_ARMS=write,patch (both by default): run one arm per process
//     to run both at once;
//   SPAKA_PATCH_BRIEFS=patisserie,notary: only these briefs.
//
// Writes e2e/.runs/agent-patch/<arm>.json and <arm>-<brief>-<turn>-<picture>.png.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { devKey as key } from "../apps/desktop/src/main/dev-keys.ts";
import { type LaunchedApp, launchApp, runsDir, SLOW } from "./app.ts";
import { maker, walk } from "./real-maker.ts";

const shots = join(runsDir, "agent-patch");
const MODEL = "openai/gpt-6.2-sol";

const ALL_BRIEFS = [
  {
    id: "patisserie",
    message:
      "A website for Maison Odile, a pâtisserie in Bordeaux: cakes and tarts to order, the pastries of the season, and the shop's hours.",
  },
  {
    id: "notary",
    message:
      "A website for Claire Duval's notary office in Rennes: what the office handles (buying a home, wills and inheritance, marriage contracts), the fees, and how to make an appointment.",
  },
  {
    id: "climbing",
    message:
      "A website for Grimpette, an indoor climbing gym for children aged 4 to 12 in Lyon: the sessions and school-holiday courses, birthday parties, prices and opening hours.",
  },
  {
    id: "bar",
    message:
      "A website for Minuit Quinze, a cocktail bar in Marseille open from 7 pm to 2 am: the cocktails, the DJ nights on Fridays and Saturdays, and how to book a table.",
  },
];
/** The changes asked after the first build: small edits in several files, then one in many. */
const FOLLOW_UPS = [
  "Add a section of five frequently asked questions just before the footer, and make the hero's title shorter.",
  "Make the main color a little darker everywhere, and add the phone number 05 56 00 00 00 and the address to the footer.",
];
const chosen = process.env.SPAKA_PATCH_BRIEFS?.split(",").map((s) => s.trim());
const BRIEFS = chosen ? ALL_BRIEFS.filter((b) => chosen.includes(b.id)) : ALL_BRIEFS;
const ARMS = (process.env.SPAKA_PATCH_ARMS ?? "write,patch").split(",").map((s) => s.trim()) as ("write" | "patch")[];

const PICTURES = [
  { id: "desktop-1", screen: "desktop", steps: [] },
  {
    id: "desktop-3",
    screen: "desktop",
    steps: [
      { action: "scroll", target: "down" },
      { action: "scroll", target: "down" },
    ],
  },
  { id: "phone-1", screen: "phone", steps: [] },
];

/** What the main process logs of the agent's stream and the preview's renderings. */
type Logged = {
  t: number;
  kind: string;
  id?: string;
  name?: string;
  isError?: boolean;
  text?: string;
  length?: number;
  costUsd?: number;
};

const WRITERS = /^(Write|Edit|Append|apply_patch)$/;

/** A turn's measures, from what was logged while it ran. */
function measure(log: Logged[], renders: number[]) {
  const calls = new Map<
    string,
    {
      name: string;
      start: number;
      firstInput?: number;
      end?: number;
      renders: number;
      firstRender?: number;
      error?: string;
      length: number;
    }
  >();
  const result = log.find((l) => l.kind === "result");
  for (const l of log) {
    if (!l.id || !l.name || !WRITERS.test(l.name)) continue;
    const call = calls.get(l.id) ?? { name: l.name, start: l.t, renders: 0, length: 0 };
    calls.set(l.id, call);
    if (l.kind === "tool-input") {
      call.firstInput ??= l.t;
      call.length = Math.max(call.length, l.length ?? 0);
    }
    if (l.kind === "tool-input-end") call.end = l.t;
    if (l.kind === "tool-result" && l.isError) call.error = l.text?.split("\n")[0]?.slice(0, 200);
  }
  for (const call of calls.values()) {
    const inside = renders.filter((r) => r >= call.start && r <= (call.end ?? call.start));
    call.renders = inside.length;
    call.firstRender = inside[0];
  }
  const list = [...calls.values()];
  const streamed = list.filter((c) => c.end && c.firstInput && c.end - c.firstInput > 500);
  return {
    seconds: result ? Math.round((result as { durationMs?: number }).durationMs ?? 0) / 1000 : undefined,
    costUsd: result?.costUsd,
    // Why the turn stopped, when it did.
    error: result?.text || undefined,
    writes: list.length,
    byTool: Object.fromEntries(
      [...new Set(list.map((c) => c.name))].map((n) => [n, list.filter((c) => c.name === n).length]),
    ),
    failed: list.filter((c) => c.error).map((c) => `${c.name}: ${c.error}`),
    inputChars: list.reduce((n, c) => n + c.length, 0),
    // How much of a call's writing time the preview showed it growing.
    followed: streamed.length
      ? Math.round(
          (100 *
            streamed.reduce(
              (n, c) => n + (c.firstRender ? (c.end! - c.firstRender) / (c.end! - c.firstInput!) : 0),
              0,
            )) /
            streamed.length,
        )
      : undefined,
    rendersPerCall: list.length ? Math.round((10 * list.reduce((n, c) => n + c.renders, 0)) / list.length) / 10 : 0,
  };
}

/** The size of each of the site's text files. */
function sizes(root: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of walk(root)) {
    const rel = relative(root, f);
    if (/\.(liquid|html|css|md|yaml|json|js|ts)$/.test(rel)) out[rel] = statSync(f).size;
  }
  return out;
}

for (const arm of ARMS)
  describe.skipIf(process.env.SPAKA_REAL_PATCH !== "1")(
    `GPT-6.2 Sol with ${arm === "patch" ? "apply_patch" : "Write and Edit"}`,
    () => {
      let launched: LaunchedApp;
      const m = maker(() => launched);
      const report: Record<string, unknown> = { arm, model: MODEL };
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const main = <T>(fn: (spaka: any, arg: any) => T, arg?: unknown) =>
        launched.app.evaluate(
          (_electron, [source, arg]) =>
            new Function("u", "a", `return (${source})(u, a)`)((globalThis as { spaka?: unknown }).spaka, arg),
          [fn.toString(), arg] as const,
        ) as Promise<Awaited<T>>;

      beforeAll(async () => {
        mkdirSync(shots, { recursive: true });
        launched = await launchApp({
          env: { SPAKA_AGENT_REPLAY: "", SPAKA_PI_APPLY_PATCH: arm === "patch" ? "1" : "" },
        });
        await launched.window.getByTestId("message-input").waitFor({ timeout: 60_000 });
        const k = key("OPENAI_API_KEY");
        if (!k) throw new Error("Set OPENAI_API_KEY in the terminal or in the repository's .env to run the trial.");
        await main((u, k) => u.piAccounts.setKey("openai", k), k);
        // The agent's stream and the preview's renderings while files are written, with their time.
        await main((u) => {
          const g = globalThis as { patchLog?: unknown[]; renders?: number[] };
          g.patchLog = [];
          g.renders = [];
          const before = u.agent.o.onAgentEvent;
          u.agent.o.onAgentEvent = (id: string, e: Record<string, unknown>) => {
            const fields = (e.fields ?? e.input) as Record<string, unknown> | undefined;
            const length = fields
              ? Object.values(fields).reduce<number>((n, v) => n + (typeof v === "string" ? v.length : 0), 0)
              : undefined;
            g.patchLog!.push({
              t: Date.now(),
              kind: e.kind,
              id: e.id,
              name: e.name,
              isError: e.isError,
              text: typeof e.text === "string" ? e.text.slice(0, 300) : undefined,
              length,
              costUsd: e.costUsd,
              durationMs: e.durationMs,
            });
            before?.(id, e);
          };
          const refresh = u.preview.refresh.bind(u.preview);
          u.preview.refresh = (final: boolean) => {
            if (!final) g.renders!.push(Date.now());
            return refresh(final);
          };
        });
      }, 120_000 * SLOW);
      afterAll(async () => {
        writeFileSync(join(shots, `${arm}.json`), JSON.stringify(report, null, 2));
        await launched?.close();
      });

      for (const brief of BRIEFS)
        test(
          `${brief.id}: built, then changed twice`,
          async () => {
            const project = await m.invoke<{ path: string }>("projects:create", brief.id);
            await m.invoke("agent:set-model", MODEL);
            const turns: Record<string, unknown>[] = [];
            const messages = [brief.message, ...FOLLOW_UPS];
            for (const [i, message] of messages.entries()) {
              const before = sizes(project.path);
              await main(() => {
                const g = globalThis as { patchLog?: unknown[]; renders?: number[] };
                g.patchLog!.splice(0);
                g.renders!.splice(0);
              });
              await m.invoke("conversation:send", message);
              const { last } = await m.drive({}, 1_800_000 * SLOW);
              const { log, renders } = (await main(() => {
                const g = globalThis as { patchLog?: unknown[]; renders?: number[] };
                return { log: g.patchLog, renders: g.renders };
              })) as { log: Logged[]; renders: number[] };
              const after = sizes(project.path);
              const grew = Object.entries(after)
                .map(([f, n]) => ({ file: f, before: before[f] ?? 0, after: n }))
                .filter((g) => g.before > 0 && g.after > g.before)
                .sort((a, b) => b.after / b.before - a.after / a.before);
              const turn = {
                message: i,
                status: (last as { status: string }).status,
                ...measure(log, renders),
                files: Object.keys(after).length,
                bytes: Object.values(after).reduce((n, s) => n + s, 0),
                bytesBefore: Object.values(before).reduce((n, s) => n + s, 0),
                grew: grew.slice(0, 5),
              };
              turns.push(turn);
              process.stdout.write(`[patch ${arm}] ${brief.id} #${i}: ${JSON.stringify(turn)}\n`);
              if (i === 0 || i === messages.length - 1) {
                const pictures = (await main(async (u, pictures) => {
                  u.preview.endTurn();
                  const out: Record<string, string> = {};
                  for (const p of pictures as typeof PICTURES) {
                    const seen = await u.preview.look("/", { screen: p.screen, steps: p.steps, fresh: true });
                    if (seen.png) out[p.id] = Buffer.from(seen.png).toString("base64");
                  }
                  return out;
                }, PICTURES)) as Record<string, string>;
                for (const [id, png] of Object.entries(pictures))
                  writeFileSync(join(shots, `${arm}-${brief.id}-${i}-${id}.png`), Buffer.from(png, "base64"));
              }
            }
            const theme = join(project.path, "theme.css");
            report[brief.id] = {
              turns,
              files: walk(project.path).map((f) => relative(project.path, f)),
              theme: existsSync(theme) ? readFileSync(theme, "utf8").length : 0,
            };
            for (const t of turns) expect(t.status).toBe("done");
          },
          3 * 1_900_000 * SLOW,
        );
    },
  );
