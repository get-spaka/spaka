// Spike: OpenRouter and Mistral in Spaka's own harness (issue #151, Q761-Q765,
// slice 0 of docs/plans/openrouter-and-mistral.md). For each listed model:
// whether its tool calls stream, a real turn with Spaka's file tools, the
// question card and a look at the page; its efforts; each provider's search;
// an image through OpenRouter. Kept on the branch spike/openrouter-mistral.
//
//   pnpm --filter @spaka/desktop exec tsx src/main/agent/pi/probe-openrouter-mistral.ts [turns|search|images|naming] [model…]
//
// The keys come from .env (Q438), never printed. Results go to
// $SPAKA_PROBE_OUT (default: a folder in os.tmpdir()).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { Agent as Loop } from "@earendil-works/pi-agent-core";
import {
  type Api,
  type AssistantMessage,
  clampThinkingLevel,
  createModels,
  getSupportedThinkingLevels,
  type Model,
} from "@earendil-works/pi-ai";
import { mistralProvider } from "@earendil-works/pi-ai/providers/mistral";
import { MISTRAL_MODELS } from "@earendil-works/pi-ai/providers/mistral.models";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { OPENROUTER_IMAGE_MODELS, OPENROUTER_MODELS } from "@earendil-works/pi-ai/providers/openrouter.models";
import { devKey } from "../../dev-keys";
import { instructionsFor } from "../instructions";
import { NAMING_INSTRUCTIONS } from "../naming";
import { type HarnessTool, piAskTool, piFileTools } from "./tools";

const OUT = process.env.SPAKA_PROBE_OUT ?? mkdtempSync(join(tmpdir(), "spaka-probe-"));
mkdirSync(OUT, { recursive: true });
const LOOK_PNG = process.env.SPAKA_PROBE_LOOK ?? "";

const keys = {
  openrouter: devKey("OPENROUTER_API_KEY"),
  mistral: devKey("MISTRAL_API_KEY"),
};
if (!keys.openrouter || !keys.mistral) throw new Error("OPENROUTER_API_KEY and MISTRAL_API_KEY are needed in .env");

const models = createModels({
  authContext: { env: async () => undefined, fileExists: async () => false },
});
models.setProvider(openrouterProvider());
models.setProvider(mistralProvider());

type Probe = { account: "openrouter" | "mistral"; id: string };
const LISTED: Probe[] = [
  { account: "openrouter", id: "openai/gpt-6.2-sol" },
  { account: "openrouter", id: "openai/gpt-6.1-terra" },
  { account: "openrouter", id: "google/gemini-4-neon" },
  { account: "openrouter", id: "google/gemini-4-hydrogen" },
  { account: "openrouter", id: "moonshotai/kimi-k3.1-pro" },
  { account: "openrouter", id: "qwen/qwen3.8-max-0902" },
  { account: "mistral", id: "mistral-large-4" },
  { account: "mistral", id: "mistral-medium-3.5" },
  { account: "mistral", id: "devstral-2512" },
];

function modelOf(p: Probe): Model<Api> {
  const catalog = (p.account === "openrouter" ? OPENROUTER_MODELS : MISTRAL_MODELS) as Record<string, Model<Api>>;
  const m = catalog[p.id];
  if (!m) throw new Error(`Not in pi-ai's catalog: ${p.account}/${p.id}`);
  return m;
}

const BRIEF =
  "Fais la page d'accueil de Pétale, une fleuriste à Nantes (12 rue Kervégan, ouvert du mardi au samedi, 9 h 30 – 19 h). " +
  "Avant de commencer, pose-moi une question avec ta carte de questions sur l'ambiance que je veux. " +
  "Puis construis la page, et regarde-la une fois dans l'aperçu avant de finir.";

function lookTool(): HarnessTool {
  return {
    name: "mcp__spaka__look_at_preview",
    label: "look_at_preview",
    description:
      "Looks at a page of the website as a visitor sees it and answers with a picture of one screen and, in text, the problems Spaka measured on it.",
    parameters: {
      type: "object",
      properties: {
        route: { type: "string", description: 'A page\'s address, e.g. "/"' },
        screen: { type: "string", enum: ["desktop", "tablet", "phone"] },
      },
      additionalProperties: false,
    },
    async execute() {
      const content: { type: string; text?: string; data?: string; mimeType?: string }[] = [
        { type: "text", text: "Page /, screen 1 of 3, desktop (1440×900). No problems measured. No errors." },
      ];
      if (LOOK_PNG)
        content.push({ type: "image", data: readFileSync(LOOK_PNG).toString("base64"), mimeType: "image/png" });
      return { content, details: undefined } as never;
    },
  } as HarnessTool;
}

type CallStat = { name: string; deltas: number; chars: number; ms: number; error?: string };

async function turn(p: Probe) {
  const model = modelOf(p);
  const root = mkdtempSync(join(tmpdir(), "spaka-probe-site-"));
  writeFileSync(join(root, "package.json"), '{ "name": "site", "private": true }\n');
  const asked: unknown[] = [];
  const tools = [
    ...piFileTools({ root, readable: [], family: "openai" }),
    piAskTool(async (_id, questions) => {
      asked.push(questions);
      const answers = Object.fromEntries(questions.map((q) => [q.question, q.options[0]?.label ?? "Peu importe"]));
      return { answer: { kind: "choices", answers } };
    }),
    lookTool(),
  ];
  const loop = new Loop({
    initialState: {
      systemPrompt: instructionsFor("short", "openai", [], false),
      model,
      thinkingLevel: model.reasoning ? "medium" : "off",
      tools,
      messages: [],
    },
    streamFn: (m, context, options) => models.streamSimple(m, context, options),
    getApiKey: () => keys[p.account],
    toolExecution: "parallel",
    sessionId: `probe-${Date.now()}`,
  });
  const calls = new Map<string, CallStat & { start: number }>();
  const open = new Map<number, string>();
  const done: CallStat[] = [];
  const errors: string[] = [];
  let cost = 0;
  let firstWrite = 0;
  let replies = 0;
  const t0 = Date.now();
  loop.subscribe((e) => {
    if (e.type === "message_update") {
      const ev = e.assistantMessageEvent;
      if (ev.type === "toolcall_start" || ev.type === "toolcall_delta") {
        // biome-ignore lint/suspicious/noExplicitAny: the partial block
        const block = ev.partial.content[ev.contentIndex] as any;
        let key = open.get(ev.contentIndex);
        if (!key && block?.id) {
          key = `${replies}:${block.id}`;
          open.set(ev.contentIndex, key);
          calls.set(key, { name: block.name ?? "?", deltas: 0, chars: 0, ms: 0, start: Date.now() });
        }
        const c = key ? calls.get(key) : undefined;
        if (c && ev.type === "toolcall_delta" && ev.delta) {
          c.deltas++;
          c.chars += ev.delta.length;
          if (block?.name) c.name = block.name;
        }
      }
      if (ev.type === "toolcall_end") {
        const key = open.get(ev.contentIndex);
        const c = key ? calls.get(key) : undefined;
        if (c) {
          c.name = ev.toolCall.name;
          c.ms = Date.now() - c.start;
          if (!c.chars) c.chars = JSON.stringify(ev.toolCall.arguments ?? {}).length;
          done.push({ name: c.name, deltas: c.deltas, chars: c.chars, ms: c.ms });
        }
        open.delete(ev.contentIndex);
      }
    }
    if (e.type === "message_end" && e.message.role === "assistant") {
      replies++;
      if (process.env.SPAKA_PROBE_TRACE)
        console.error(
          `[${p.id}] reply ${replies} at ${Math.round((Date.now() - t0) / 1000)} s: ${(e.message as AssistantMessage).stopReason}, ${(e.message as AssistantMessage).content.map((c) => (c.type === "toolCall" ? c.name : `${c.type}:${(c as { text?: string }).text?.length ?? 0}`)).join(", ")}`,
        );
      open.clear();
      const m = e.message as AssistantMessage;
      cost += m.usage?.cost?.total ?? 0;
      if (m.stopReason === "error") errors.push(m.errorMessage ?? "error");
    }
    if (e.type === "tool_execution_end") {
      if (e.isError) {
        // biome-ignore lint/suspicious/noExplicitAny: the result's text
        const text = ((e.result?.content ?? []) as any[]).map((c) => c.text ?? "").join(" ");
        errors.push(`${e.toolName}: ${text.slice(0, 200)}`);
      }
      if ((e.toolName === "Write" || e.toolName === "Edit") && !firstWrite) firstWrite = Date.now() - t0;
    }
  });
  const timeout = setTimeout(() => loop.abort(), 8 * 60_000);
  try {
    await loop.prompt(BRIEF);
  } catch (e) {
    errors.push(String(e));
  } finally {
    clearTimeout(timeout);
  }
  const total = Date.now() - t0;
  const files = listFiles(root);
  const last = loop.state.messages.at(-1) as AssistantMessage | undefined;
  const result = {
    model: `${p.account}/${p.id}`,
    seconds: Math.round(total / 1000),
    firstWriteSeconds: Math.round(firstWrite / 1000),
    replies,
    cost: Number(cost.toFixed(4)),
    calls: done.reduce<Record<string, number>>((a, c) => ({ ...a, [c.name]: (a[c.name] ?? 0) + 1 }), {}),
    writes: done
      .filter((c) => c.name === "Write" || c.name === "Edit")
      .map((c) => ({ name: c.name, chars: c.chars, deltas: c.deltas, ms: c.ms })),
    asked: asked.length,
    errors,
    files,
    stop: last?.role === "assistant" ? last.stopReason : last?.role,
    lastText:
      last?.role === "assistant"
        ? last.content
            .flatMap((c) => (c.type === "text" ? [c.text] : []))
            .join("")
            .slice(0, 400)
        : "",
  };
  const dir = join(OUT, p.id.replaceAll("/", "_"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "result.json"), JSON.stringify(result, null, 2));
  for (const f of files) {
    const to = join(dir, "site", f.path);
    mkdirSync(join(to, ".."), { recursive: true });
    writeFileSync(to, readFileSync(join(root, f.path)));
  }
  rmSync(root, { recursive: true, force: true });
  return result;
}

function listFiles(root: string, dir = root): { path: string; bytes: number }[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) return listFiles(root, abs);
    return [{ path: relative(root, abs), bytes: statSync(abs).size }];
  });
}

// --- Search -----------------------------------------------------------------

const QUERY = "Horaires d'ouverture et adresse du Jardin des Plantes de Nantes";

async function openrouterSearch(id: string) {
  const model = modelOf({ account: "openrouter", id });
  const sources = new Map<string, string>();
  const t0 = Date.now();
  const raw: unknown[] = [];
  const m = await models.completeSimple(
    model,
    {
      systemPrompt: "Search the web for what is asked, then answer with the facts found, briefly.",
      messages: [{ role: "user", content: QUERY, timestamp: Date.now() }],
    },
    {
      apiKey: keys.openrouter,
      reasoning: "low",
      // biome-ignore lint/suspicious/noExplicitAny: the request
      onPayload: (payload: any) => ({ ...payload, plugins: [{ id: "web", max_results: 5 }] }),
      onProviderStreamEvent: (event: unknown) => {
        // biome-ignore lint/suspicious/noExplicitAny: OpenRouter's chunks
        const e = event as any;
        raw.push(e);
        for (const choice of e?.choices ?? [])
          for (const a of [...(choice.delta?.annotations ?? []), ...(choice.message?.annotations ?? [])])
            if (a.type === "url_citation") sources.set(a.url_citation?.url ?? a.url, a.url_citation?.title ?? a.title);
      },
    },
  );
  writeFileSync(
    join(OUT, `search-openrouter-${id.replaceAll("/", "_")}.jsonl`),
    raw.map((r) => JSON.stringify(r)).join("\n"),
  );
  return {
    model: `openrouter/${id}`,
    seconds: (Date.now() - t0) / 1000,
    stop: m.stopReason,
    error: m.errorMessage,
    cost: m.usage?.cost?.total,
    text: m.content
      .flatMap((c) => (c.type === "text" ? [c.text] : []))
      .join("")
      .slice(0, 600),
    sources: [...sources].map(([url, title]) => ({ url, title })),
  };
}

/** Mistral's web_search is a tool of its Conversations API, not of its chat completions. */
async function mistralSearch(id: string) {
  const t0 = Date.now();
  const res = await fetch("https://api.mistral.ai/v1/conversations", {
    method: "POST",
    headers: { authorization: `Bearer ${keys.mistral}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: id,
      inputs: QUERY,
      instructions: "Search the web for what is asked, then answer with the facts found, briefly.",
      tools: [{ type: "web_search" }],
      store: false,
    }),
  });
  const body = await res.json();
  writeFileSync(join(OUT, `search-mistral-${id}.json`), JSON.stringify(body, null, 2));
  const text: string[] = [];
  const sources = new Map<string, string>();
  for (const o of body.outputs ?? []) {
    if (o.type !== "message.output") continue;
    for (const c of typeof o.content === "string" ? [{ type: "text", text: o.content }] : (o.content ?? [])) {
      if (c.type === "text") text.push(c.text);
      if (c.type === "tool_reference" && c.url) sources.set(c.url, c.title);
    }
  }
  return {
    model: `mistral/${id}`,
    status: res.status,
    seconds: (Date.now() - t0) / 1000,
    usage: body.usage,
    text: text.join("").slice(0, 600),
    sources: [...sources].map(([url, title]) => ({ url, title })),
    error: res.ok ? undefined : JSON.stringify(body).slice(0, 400),
  };
}

// --- Images -----------------------------------------------------------------

async function image(id: string, aspect: string) {
  const model = (OPENROUTER_IMAGE_MODELS as Record<string, never>)[id];
  if (!model) throw new Error(`No image model ${id}`);
  const t0 = Date.now();
  const out = await models.generateImages(
    model,
    {
      input: [
        {
          type: "text",
          text: "Un bouquet de pivoines roses sur un comptoir en bois clair, lumière du matin, photographie.",
        },
      ],
    },
    {
      apiKey: keys.openrouter,
      // biome-ignore lint/suspicious/noExplicitAny: the request
      onPayload: (payload: any) => ({ ...payload, image_config: { aspect_ratio: aspect, image_size: "2K" } }),
    } as never,
  );
  const images = out.output.filter((o) => o.type === "image") as { data: string; mimeType: string }[];
  const sizes = images.map((img, i) => {
    const buf = Buffer.from(img.data, "base64");
    const file = join(OUT, `image-${id.replaceAll("/", "_")}-${i}.${img.mimeType.split("/")[1]}`);
    writeFileSync(file, buf);
    return { mimeType: img.mimeType, bytes: buf.length, ...pngSize(buf), file };
  });
  return {
    model: `openrouter/${id}`,
    aspect,
    seconds: (Date.now() - t0) / 1000,
    stop: out.stopReason,
    error: out.errorMessage,
    cost: out.usage?.cost?.total,
    images: sizes,
  };
}

function pngSize(buf: Buffer): { width?: number; height?: number } {
  if (buf.subarray(1, 4).toString() === "PNG") return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  // JPEG: the first SOF marker.
  for (let i = 2; i < buf.length - 9; ) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1] as number;
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return {};
}

// --- Naming -----------------------------------------------------------------

async function naming(p: Probe) {
  const model = modelOf(p);
  const t0 = Date.now();
  const m = await models.completeSimple(
    model,
    {
      systemPrompt:
        "Name the website the maker describes: two to four words, in the language of the message. Answer with the name alone.",
      messages: [{ role: "user", content: BRIEF, timestamp: Date.now() }],
    },
    (() => {
      const level = clampThinkingLevel(model, "minimal");
      return { apiKey: keys[p.account], ...(level !== "off" ? { reasoning: level } : {}) };
    })(),
  );
  return {
    model: `${p.account}/${p.id}`,
    seconds: (Date.now() - t0) / 1000,
    stop: m.stopReason,
    error: m.errorMessage,
    text: m.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join(""),
    cost: m.usage?.cost?.total,
  };
}

// --- Main -------------------------------------------------------------------

async function main() {
  const [what = "turns", ...only] = process.argv.slice(2);
  const pick = only.length ? LISTED.filter((p) => only.some((o) => p.id.includes(o))) : LISTED;
  const results: unknown[] = [];
  const say = (r: unknown) => {
    results.push(r);
    console.log(JSON.stringify(r, null, 2));
  };
  if (what === "efforts")
    for (const p of LISTED) {
      const m = modelOf(p);
      say({
        model: `${p.account}/${p.id}`,
        reasoning: m.reasoning,
        input: m.input,
        levels: getSupportedThinkingLevels(m),
        cost: m.cost,
        context: m.contextWindow,
      });
    }
  if (what === "turns") {
    const settled = await Promise.allSettled(pick.map((p) => turn(p)));
    for (const [i, s] of settled.entries())
      say(s.status === "fulfilled" ? s.value : { model: pick[i]?.id, failed: String(s.reason) });
  }
  if (what === "search") {
    for (const id of ["openai/gpt-6.2-sol", "google/gemini-4-neon", "moonshotai/kimi-k3.1-pro"])
      say(await openrouterSearch(id).catch((e) => ({ model: id, failed: String(e) })));
    for (const id of ["mistral-large-4", "mistral-medium-3.5", "devstral-2512"])
      say(await mistralSearch(id).catch((e) => ({ model: id, failed: String(e) })));
  }
  if (what === "images") {
    say(await image("google/gemini-nano-banana-2.1", "16:9").catch((e) => ({ failed: String(e) })));
    say(await image("openai/gpt-image-2", "16:9").catch((e) => ({ failed: String(e) })));
  }
  if (what === "naming") {
    say(await naming({ account: "openrouter", id: "openai/gpt-6.1-terra" }).catch((e) => ({ failed: String(e) })));
    say(await naming({ account: "mistral", id: "mistral-small-2603" }).catch((e) => ({ failed: String(e) })));
  }
  writeFileSync(join(OUT, `${what}.json`), JSON.stringify(results, null, 2));
  console.log(`results in ${OUT}`);
}

await main();
