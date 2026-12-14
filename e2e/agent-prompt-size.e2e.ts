// The prompt-size spike's bench (docs/spikes/prompt-size.md): one website
// built with a real agent in three messages, a new website, a page with a
// form, then two things that change in place (an opening status refreshed on
// its own, a search box filtering a list as the visitor types). Run once
// before a change to the instructions and once after, with a label for each,
// to compare: each turn's status and time, the skills read, the
// htmx written and whether any of it is htmx 2's, the forms and fragments
// tried in the preview, and the problems a look at each page finds.
// Opt-in, as the other checks with a real agent:
//
//   SPAKA_REAL_AGENT=1: Claude, in the packaged app (`pnpm package` first),
//     with .cache/agent-config signed in;
//   SPAKA_REAL_PI=1: a model of Spaka's own harness, SPAKA_PROMPT_PI_MODEL
//     (gemini/gemini-4-hydrogen by default), on the key of the repository's
//     .env or the terminal (never printed);
//   SPAKA_PROMPT_LABEL=before|after|… (after by default);
//   SPAKA_PROMPT_SCENARIO=cold: instead of the café, one message asking a new
//     website for htmx that htmx 2 spells otherwise (files named …-cold).
//
// Writes e2e/.runs/agent-prompt-size/<label>-<agent>.json (pi for Gemini,
// pi-<provider> for another model), its recording, the pictures of each
// page, and <label>-<agent>-site/: the finished website's files (without
// node_modules and media) and every screen of each page on desktop (up to
// 12, a record's page left out), in screens/, for a judge to read.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { parse } from "yaml";
import { devKey as key } from "../apps/desktop/src/main/dev-keys.ts";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { agentConfigDir, type LaunchedApp, launchApp, runsDir, SLOW } from "./app.ts";
import { sampleValues } from "./guestbook-check.ts";
import { maker, walk } from "./real-maker.ts";

const configDir = agentConfigDir();
const out = join(runsDir, "agent-prompt-size");
const label = process.env.SPAKA_PROMPT_LABEL || "after";
const piModel = process.env.SPAKA_PROMPT_PI_MODEL || "gemini/gemini-4-hydrogen";
/** The files' name for the agent: pi for Gemini, pi-<provider> for another model of the harness. */
const piName = piModel.startsWith("gemini/") ? "pi" : `pi-${piModel.split("/")[0]}`;

const CAFE = [
  {
    id: "new-site",
    message:
      "A website for Le Comptoir Vert, a vegetarian café in Lyon: the weekly menu with its dishes and prices, the weekend brunch, and the opening hours.",
  },
  {
    id: "form-page",
    message:
      "Add a page where people book a table for the weekend brunch: a form with their name, e-mail, phone, the day, the number of people and a note. Put it in the menu.",
  },
  {
    id: "htmx",
    message:
      "On the home page, show whether the café is open right now or when it next opens, refreshed on its own every minute without reloading the page. And on the menu page, add a search box that filters the dishes as the visitor types, without reloading the page.",
  },
];

/**
 * htmx from cold: a new website in one message, whose interactions call for
 * what htmx 4 spells otherwise than htmx 2 (a button disabled during the
 * request, a handler after it, the response's status), before any skill is read.
 */
const COLD = [
  {
    id: "cold",
    message:
      'A one-page website for Souffle, a yoga studio in Nantes: the classes of the week with a "Show more classes" button that adds the next ones under the list without reloading the page, and a newsletter sign-up form whose button is disabled while it sends, which is cleared once the sign-up worked and shows a short confirmation that disappears after three seconds.',
  },
];
const scenario = process.env.SPAKA_PROMPT_SCENARIO === "cold" ? "cold" : "cafe";
const STEPS = scenario === "cold" ? COLD : CAFE;

/** What htmx 4 no longer has, or spells otherwise: written, it is htmx 2's (ADR 0004). */
const HTMX2 = [
  /\bhx-disabled-elt\b/,
  /\bhx-(ext|vars|params|prompt|request|disinherit|inherit|history)\s*=/,
  /htmx:[a-z]+[A-Z]\w*/, // camelCase events: htmx:afterRequest
  /hx-on(::|:htmx:)[a-z]+-[a-z-]+/, // dashed events: hx-on::after-request
  /event\.detail\.(successful|xhr|failed)/,
  /<script[^>]*htmx/i,
];

type Turn = Record<string, unknown>;

const CASES = [
  { agent: "claude", run: process.env.SPAKA_REAL_AGENT === "1" },
  { agent: "pi", run: process.env.SPAKA_REAL_PI === "1" },
];

/** The site's templates: pages, parts and fragments. */
const templates = (path: string) =>
  ["pages", "parts", "fragments"].flatMap((dir) =>
    walk(join(path, dir))
      .filter((f) => f.endsWith(".liquid"))
      .map((f) => ({ file: relative(path, f), text: readFileSync(f, "utf8") })),
  );

/** Every hx- attribute written, and those of htmx 2. */
function htmxOf(path: string) {
  const attributes: string[] = [];
  const htmx2: string[] = [];
  const scripts = walk(join(path, "scripts")).map((f) => ({ file: relative(path, f), text: readFileSync(f, "utf8") }));
  for (const { file, text } of [...templates(path), ...scripts]) {
    for (const m of text.matchAll(/\bhx-[\w:.-]+(?:=("[^"]*"|'[^']*'))?/g)) attributes.push(`${file}: ${m[0]}`);
    for (const pattern of HTMX2)
      for (const m of text.matchAll(
        new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`),
      ))
        htmx2.push(`${file}: ${m[0]}`);
  }
  return { count: attributes.length, attributes, htmx2 };
}

for (const { agent, run } of CASES)
  describe.skipIf(!run)(
    `the ${agent} agent builds ${scenario === "cold" ? "a yoga studio's website" : "a café's website in three messages"} (${label})`,
    () => {
      let launched: LaunchedApp;
      const m = maker(() => launched);
      const name = `${agent === "pi" ? piName : agent}${scenario === "cold" ? "-cold" : ""}`;
      const record = join(out, `${label}-${name}.jsonl`);
      const report: Record<string, unknown> = { agent, label, model: agent === "pi" ? piModel : "default" };
      let project: { path: string };
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const main = <T>(fn: (spaka: any, arg: any) => T, arg?: unknown) =>
        launched.app.evaluate(
          (_electron, [source, arg]) =>
            new Function("u", "a", `return (${source})(u, a)`)((globalThis as { spaka?: unknown }).spaka, arg),
          [fn.toString(), arg] as const,
        ) as Promise<Awaited<T>>;
      const page = (code: string) => main((u, c) => u.preview.view.webContents.executeJavaScript(c), code);

      /** The finished website, its files and every screen of each page, for a judge. */
      const keepSite = async (dir: string) => {
        rmSync(dir, { recursive: true, force: true });
        cpSync(project.path, dir, {
          recursive: true,
          filter: (f) => !/[/\\](node_modules|media|\.[^/\\]+)$/.test(f),
        });
        const shots = join(dir, "screens");
        mkdirSync(shots, { recursive: true });
        // The pages with an address of their own; a record's page ([name].liquid) is left out.
        const routes = walk(join(project.path, "pages"))
          .map((f) => relative(join(project.path, "pages"), f).replace(/\\/g, "/"))
          .filter((f) => /\.(liquid|html)$/.test(f) && !f.includes("[") && !/(^|\/)_/.test(f))
          .map((f) => `/${f.replace(/\.(liquid|html)$/, "").replace(/(^|\/)index$/, "")}`);
        // A screen down scrolls 0.9 of one: down again until the look says it shows the page's last
        // screen, then one more at the very bottom (the last screen can begin above it), the 12th
        // picture at the latest; a failed look is tried once more; 10 minutes in all.
        const deadline = Date.now() + 600_000;
        for (const route of routes) {
          if (Date.now() >= deadline) {
            process.stdout.write(`[prompt-size ${label} ${name}] out of time: ${route} not photographed\n`);
            continue;
          }
          for (let n = 0, failed = 0, ended = false; n < 12 && failed < 2 && Date.now() < deadline; n++) {
            const seen = (await main(
              async (u, [r, k, bottom]) => {
                const steps = bottom
                  ? [{ action: "scroll", target: "bottom" }]
                  : Array.from({ length: k }, () => ({ action: "scroll", target: "down" }));
                const s = await u.preview.look(r, { screen: "desktop", fresh: true, steps });
                return {
                  screen: s.position?.screen ?? 0,
                  of: s.position?.of ?? 0,
                  png: s.png ? Buffer.from(s.png).toString("base64") : "",
                };
              },
              [route, n, ended],
            ).catch(() => ({ screen: 0, of: 0, png: "" }))) as { screen: number; of: number; png: string };
            if (!seen.png || !seen.of) {
              failed++;
              process.stdout.write(`[prompt-size ${label} ${name}] no picture ${n + 1} of ${route}\n`);
              n--; // the same picture once more
              continue;
            }
            failed = 0;
            writeFileSync(
              join(shots, `${route === "/" ? "(home)" : route.slice(1).replace(/\//g, "~")}-${n + 1}.png`),
              Buffer.from(seen.png, "base64"),
            );
            if (ended) break;
            // The last screen reached, or one picture left: one more look at the very bottom.
            if (seen.screen >= seen.of && n === 0) break;
            if (seen.screen >= seen.of || n === 10) ended = true;
          }
        }
      };

      beforeAll(async () => {
        mkdirSync(out, { recursive: true });
        rmSync(record, { force: true });
        launched =
          agent === "claude"
            ? await launchApp({
                packaged: true,
                env: { SPAKA_AGENT_REPLAY: "", SPAKA_AGENT_CONFIG_DIR: configDir, SPAKA_AGENT_RECORD: record },
              })
            : await launchApp({ packaged: true, env: { SPAKA_AGENT_REPLAY: "", SPAKA_PI_RECORD: record } });
        await launched.window.getByTestId("message-input").waitFor({ timeout: slow(60_000) });
        if (agent === "claude") {
          for (const started = Date.now(); (await m.invoke<{ auth: string }>("agent:status")).auth !== "signed-in"; ) {
            if (Date.now() - started > 30_000) throw new Error("Claude is not signed in in .cache/agent-config.");
            await new Promise((r) => setTimeout(r, 500));
          }
        } else {
          const provider = piModel.split("/")[0]!;
          const name = {
            gemini: "GEMINI_API_KEY",
            openai: "OPENAI_API_KEY",
            openrouter: "OPENROUTER_API_KEY",
            mistral: "MISTRAL_API_KEY",
          }[provider];
          if (!name) throw new Error(`No key known for ${provider}: use gemini, openai, openrouter or mistral.`);
          const value = key(name);
          if (!value) throw new Error(`Set ${name} in the terminal or in the repository's .env.`);
          await main((u, [p, k]) => u.piAccounts.setKey(p, k), [provider, value]);
        }
        project = await m.invoke<{ path: string }>(
          "projects:create",
          scenario === "cold" ? "Souffle" : "Le Comptoir Vert",
        );
        if (agent === "pi") await m.invoke("agent:set-model", piModel);
      }, 120_000 * SLOW);
      afterAll(async () => {
        try {
          writeFileSync(join(out, `${label}-${name}.json`), JSON.stringify(report, null, 2));
          if (project && launched)
            await keepSite(join(out, `${label}-${name}-site`)).catch((error) =>
              process.stdout.write(`[prompt-size ${label} ${name}] the site was not kept: ${error}\n`),
            );
        } finally {
          await launched?.close();
        }
      }, 900_000 * SLOW);

      for (const step of STEPS)
        test(
          `${step.id}`,
          async () => {
            const started = Date.now();
            await m.invoke("conversation:send", step.message);
            const { last } = await m.drive({}, 1_800_000 * SLOW);
            const { items } = await m.invoke<{
              items: { kind: string; parts?: { kind: string; activity?: { label: string }; text?: string }[] }[];
            }>("conversation:get");
            const turn = items.filter((i) => i.kind === "agent").at(-1)!;
            const lines = (turn.parts ?? []).flatMap((p) => (p.activity ? [p.activity.label] : []));
            const said = (turn.parts ?? []).flatMap((p) => (p.kind === "text" && p.text ? [p.text] : [])).join("\n");
            const skills = [
              ...new Set(
                lines.flatMap((l) =>
                  [
                    "web-design",
                    "gallery",
                    "datasources",
                    "htmx-patterns",
                    "site-scripts",
                    "server-modules",
                    "app-design",
                  ].filter((s) => l.includes(s)),
                ),
              ),
            ];
            const htmx = htmxOf(project.path);

            // Each page looked at, its problems and errors kept, its first screen photographed.
            const pages = walk(join(project.path, "pages"))
              .filter((f) => f.endsWith(".liquid") && !f.includes("["))
              .map(
                (f) =>
                  `/${relative(join(project.path, "pages"), f)
                    .replace(/\.liquid$/, "")
                    .replace(/(^|\/)index$/, "")}`,
              );
            const looks: Record<string, { problems: string[]; errors: string[] }> = {};
            await main((u) => u.preview.endTurn());
            for (const route of pages) {
              const seen = (await main(async (u, r) => {
                const s = await u.preview.look(r, { screen: "desktop", fresh: true });
                return {
                  problems: s.problems,
                  errors: s.errors,
                  png: s.png ? Buffer.from(s.png).toString("base64") : "",
                };
              }, route)) as { png: string; problems?: string[]; errors: string[] };
              looks[route] = { problems: seen.problems ?? [], errors: seen.errors };
              if (seen.png)
                writeFileSync(
                  join(out, `${label}-${name}-${step.id}${route.replace(/\//g, "_") || "_home"}.png`),
                  Buffer.from(seen.png, "base64"),
                );
            }

            // The forms posted as a visitor would, empty then filled.
            const forms: Record<string, unknown>[] = [];
            for (const name of existsSync(join(project.path, "data")) ? readdirSync(join(project.path, "data")) : []) {
              const file = join(project.path, "data", name, "_datasource.yaml");
              if (!existsSync(file)) continue;
              const definition = parse(readFileSync(file, "utf8")) ?? {};
              if (definition.collected !== true) continue;
              // A visitor never sends a private field: Spaka refuses it.
              const fields = (
                (definition.fields ?? []) as { name: string; kind: string; choices?: string[]; private?: boolean }[]
              ).filter((f) => !f.private);
              // A choice takes its first choice, which sampleValues does not know.
              const values = {
                ...sampleValues(fields, "Anne"),
                ...Object.fromEntries(fields.filter((f) => f.choices?.length).map((f) => [f.name, f.choices![0]!])),
              };
              const tried = (await page(`(async () => {
              const send = (body) => fetch("/_data/${name}", { method: "POST", headers: { "hx-request": "true" }, body: new URLSearchParams(body) });
              const empty = await send({});
              const filled = await send(${JSON.stringify(values)});
              return { empty: empty.status, filled: filled.status };
            })()`)) as { empty: number; filled: number };
              const posting = templates(project.path).filter((t) => t.text.includes(`/_data/${name}`));
              forms.push({
                name,
                ...tried,
                status422: posting.some((t) => /hx-status:422/.test(t.text)),
                postedFrom: posting.map((t) => t.file),
              });
            }

            // The fragments asked for as htmx would, with a search word.
            const fragments: Record<string, number> = {};
            for (const f of walk(join(project.path, "fragments")).filter((f) => f.endsWith(".liquid"))) {
              const name = relative(join(project.path, "fragments"), f).replace(/\.liquid$/, "");
              fragments[name] = (await page(
                `fetch("/fragments/${name}?q=tofu", { headers: { "hx-request": "true" } }).then((r) => r.status)`,
              )) as number;
            }
            const scripts = walk(join(project.path, "scripts")).map((f) => relative(project.path, f));
            const server = walk(join(project.path, "server")).map((f) => relative(project.path, f));

            report[step.id] = {
              status: (last as { status: string }).status,
              seconds: Math.round((Date.now() - started) / 1000),
              skills,
              htmx,
              forms,
              fragments,
              scripts,
              server,
              looks,
              lines,
              said,
              files: walk(project.path).map((f) => relative(project.path, f)),
            } satisfies Turn;
            process.stdout.write(
              `[prompt-size ${label} ${name}] ${step.id}: ${(last as { status: string }).status} in ${Math.round((Date.now() - started) / 1000)} s, skills ${skills.join(",")}, ${htmx.count} hx- attributes, ${htmx.htmx2.length} of htmx 2, forms ${JSON.stringify(forms)}, fragments ${JSON.stringify(fragments)}\n`,
            );
            expect((last as { status: string }).status).toBe("done");
          },
          1_900_000 * SLOW,
        );
    },
  );
