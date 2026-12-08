// The web search of Spaka's own harness (Q276, Q763): the provider's own
// search, OpenAI's web_search, Google Search, OpenRouter's web plugin or
// Mistral's web_search, so no other key is needed and the queries stay with
// the maker's provider. It runs as a request of its own, made by the WebSearch
// tool: Google Search beside function tools needs server-side tool parts in
// the conversation, which pi-ai does not keep, and OpenAI's would leave
// reasoning items without the call they led to. Mistral's is a tool of its
// Conversations API, which pi-ai does not call: Spaka asks it itself.
import type { Api, AssistantMessage, ClientIdentity, Model, Models } from "@earendil-works/pi-ai";
import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import { lightestThinking, piModel } from "./models";

export type Source = { title: string; url: string };
export type SearchAnswer = { text: string; sources: Source[]; cost: number; suggestions?: string };
/** What a search hands the agent, and what the maker is shown beside it. */
export type SearchFound = { text: string; suggestions?: string };

const INSTRUCTIONS =
  "Search the web for what is asked, then answer with the facts found, briefly, in the language of the question. Keep names, addresses, prices, dates and opening hours exactly as the sources give them. When nothing reliable is found, say so.";

const GOOGLE_APIS = new Set(["google-generative-ai", "google-vertex"]);
const OPENAI_APIS = new Set(["openai-responses", "openai-codex-responses", "azure-openai-responses"]);
/** OpenRouter's requests are chat completions, as other providers' are: its search is told by the provider. */
export const OPENROUTER = "openrouter";
/**
 * Mistral answers "not in use" to Devstral 2 on its Conversations API
 * (docs/spikes/openrouter-mistral.md): a search of its website's is made by
 * Mistral Medium 3.5, on the same key, as Q763 gives search to the account.
 */
const MISTRAL_NO_SEARCH = /^(devstral|codestral)/;
const MISTRAL_SEARCHER = "mistral-medium-3.5";

/** How a model's search is asked for: its API, or OpenRouter's plugin. */
export const searchApi = (model: Pick<Model<Api>, "api" | "provider">): string =>
  model.provider === OPENROUTER ? OPENROUTER : model.api;

/** Whether the model's provider has a search of its own. */
export function canSearch(model: Model<Api>): boolean {
  // OpenRouter's plugin rides on its chat completions, not on the Anthropic shape it also serves.
  if (model.provider === OPENROUTER) return model.api === "openai-completions";
  if (model.provider === "mistral") return true;
  return GOOGLE_APIS.has(model.api) || OPENAI_APIS.has(model.api);
}

// biome-ignore lint/suspicious/noExplicitAny: the provider's request, as pi-ai built it
type Payload = Record<string, any>;

/** The request with the provider's search as its only tool. */
export function withSearch(api: string, payload: Payload): Payload {
  if (GOOGLE_APIS.has(api)) {
    const { toolConfig: _, ...config } = payload.config ?? {};
    return { ...payload, config: { ...config, tools: [{ googleSearch: {} }] } };
  }
  if (OPENAI_APIS.has(api)) {
    const include = new Set<string>([...(payload.include ?? []), "web_search_call.action.sources"]);
    const { tool_choice: _, ...rest } = payload;
    return { ...rest, tools: [{ type: "web_search" }], include: [...include] };
  }
  if (api === OPENROUTER) {
    const { tools: _, tool_choice: __, ...rest } = payload;
    return { ...rest, plugins: [{ id: "web", max_results: 5 }] };
  }
  return payload;
}

/** The sources one event of the provider's stream names. */
export function sourcesIn(api: string, event: unknown): Source[] {
  // biome-ignore lint/suspicious/noExplicitAny: the provider's own events
  const e = event as any;
  if (GOOGLE_APIS.has(api)) {
    const chunks = e?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    return chunks.flatMap((c: { web?: { uri?: string; title?: string } }) =>
      c.web?.uri ? [{ title: c.web.title || host(c.web.uri), url: c.web.uri }] : [],
    );
  }
  if (api === OPENROUTER)
    return (e?.choices ?? []).flatMap(
      (choice: { delta?: { annotations?: unknown[] }; message?: { annotations?: unknown[] } }) =>
        [...(choice.delta?.annotations ?? []), ...(choice.message?.annotations ?? [])].flatMap((a) => {
          const c = (a as { type?: string; url_citation?: { url?: string; title?: string } }).url_citation;
          return (a as { type?: string }).type === "url_citation" && c?.url
            ? [{ title: c.title || host(c.url), url: c.url }]
            : [];
        }),
    );
  if (OPENAI_APIS.has(api) && e?.type === "response.output_item.done") {
    const item = e.item;
    if (item?.type === "message")
      return (item.content ?? []).flatMap((c: { annotations?: { type: string; url?: string; title?: string }[] }) =>
        (c.annotations ?? []).flatMap((a) =>
          a.type === "url_citation" && a.url ? [{ title: a.title || host(a.url), url: a.url }] : [],
        ),
      );
    if (item?.type === "web_search_call")
      return (item.action?.sources ?? []).flatMap((s: { url?: string; title?: string }) =>
        s.url ? [{ title: s.title || host(s.url), url: s.url }] : [],
      );
  }
  return [];
}

/**
 * Google's Search Suggestions for one event of its stream: the HTML of
 * groundingMetadata.searchEntryPoint, which Google's terms ask to show the
 * person who searched, beside what was found (Q424).
 */
export function suggestionsIn(api: string, event: unknown): string | undefined {
  if (!GOOGLE_APIS.has(api)) return undefined;
  // biome-ignore lint/suspicious/noExplicitAny: the provider's own events
  const html = (event as any)?.candidates?.[0]?.groundingMetadata?.searchEntryPoint?.renderedContent;
  return typeof html === "string" && html.trim() ? html : undefined;
}

/** Searches the web with the model's provider and answers with what it found and where. */
export async function providerSearch(o: {
  models: Models;
  model: Model<Api>;
  apiKey?: string;
  identity?: ClientIdentity;
  query: string;
  signal?: AbortSignal;
  /** Mistral's request, in place of the network's: for checks. */
  fetch?: typeof fetch;
}): Promise<SearchAnswer> {
  const { model } = o;
  if (!canSearch(model)) throw new Error("This model's provider has no web search.");
  if (model.provider === "mistral") {
    const searcher = MISTRAL_NO_SEARCH.test(model.id) ? (piModel("mistral", MISTRAL_SEARCHER) ?? model) : model;
    return mistralSearch({ ...o, model: searcher, get: o.fetch ?? fetch });
  }
  const api = searchApi(model);
  const found = new Map<string, Source>();
  let suggestions: string | undefined;
  // Low, or none for a model that has nothing between none and high (Mistral Medium 3.5 on OpenRouter).
  const level = getSupportedThinkingLevels(model).includes("low") ? "low" : lightestThinking(model);
  const message: AssistantMessage = await o.models.completeSimple(
    model,
    { systemPrompt: INSTRUCTIONS, messages: [{ role: "user", content: o.query, timestamp: Date.now() }] },
    {
      apiKey: o.apiKey,
      identity: o.identity,
      signal: o.signal,
      ...(level !== "off" ? { reasoning: level } : {}),
      onPayload: (payload) => withSearch(api, payload as Payload),
      onProviderStreamEvent: (event) => {
        for (const s of sourcesIn(api, event)) if (!found.has(s.url)) found.set(s.url, s);
        suggestions = suggestionsIn(model.api, event) ?? suggestions;
      },
    },
  );
  if (message.stopReason === "error" || message.stopReason === "aborted")
    throw new Error(message.errorMessage || "The search failed.");
  const text = message.content
    .flatMap((c) => (c.type === "text" ? [c.text] : []))
    .join("")
    .trim();
  return {
    text,
    sources: [...found.values()],
    cost: message.usage?.cost?.total ?? 0,
    ...(suggestions ? { suggestions } : {}),
  };
}

/**
 * Mistral's web_search, through its Conversations API: the answer's text, its
 * sources from the references it cites, or, for a model that cites none
 * (Mistral Large 4), from its searches' results. Mistral gives no price back:
 * the cost is that of the tokens.
 */
async function mistralSearch(o: {
  model: Model<Api>;
  apiKey?: string;
  query: string;
  signal?: AbortSignal;
  get: typeof fetch;
}): Promise<SearchAnswer> {
  if (!o.apiKey) throw new Error("No key for Mistral.");
  const response = await o.get(`${o.model.baseUrl.replace(/\/$/, "")}/v1/conversations`, {
    method: "POST",
    headers: { authorization: `Bearer ${o.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: o.model.id,
      inputs: o.query,
      instructions: INSTRUCTIONS,
      tools: [{ type: "web_search" }],
      store: false,
    }),
    ...(o.signal ? { signal: o.signal } : {}),
  });
  const read = (await response.json().catch(() => undefined)) as Payload | undefined;
  if (!response.ok) {
    const why = read?.message ?? read?.detail ?? "";
    throw new Error(
      `Mistral's search failed (${response.status}): ${typeof why === "string" ? why : JSON.stringify(why)}`.trim(),
    );
  }
  if (!read) throw new Error("Mistral's search answered with something that is not JSON.");
  return mistralAnswer(o.model, read);
}

/** What Mistral's Conversations API answered, read. */
export function mistralAnswer(model: Model<Api>, body: Payload): SearchAnswer {
  const text: string[] = [];
  const cited = new Map<string, Source>();
  const searched = new Map<string, Source>();
  for (const output of body.outputs ?? []) {
    if (output.type === "message.output") {
      const content = typeof output.content === "string" ? [{ type: "text", text: output.content }] : output.content;
      for (const c of content ?? []) {
        if (c.type === "text" && typeof c.text === "string") text.push(c.text);
        if (c.type === "tool_reference" && c.url && !cited.has(c.url))
          cited.set(c.url, { title: c.title || host(c.url), url: c.url });
      }
    }
    if (output.type === "tool.execution" && output.name === "web_search") {
      try {
        const results = JSON.parse(output.info?.result ?? "{}") as Record<string, { url?: string; title?: string }>;
        for (const r of Object.values(results))
          if (r?.url && !searched.has(r.url)) searched.set(r.url, { title: r.title || host(r.url), url: r.url });
      } catch {}
    }
  }
  const usage = body.usage ?? {};
  const cost =
    ((usage.prompt_tokens ?? 0) * model.cost.input + (usage.completion_tokens ?? 0) * model.cost.output) / 1_000_000;
  return { text: text.join("").trim(), sources: [...(cited.size ? cited : searched).values()], cost };
}

/** What the agent reads: the answer, then its sources. */
export function searchResult(answer: SearchAnswer): string {
  const text = answer.text || "The search found nothing.";
  if (!answer.sources.length) return text;
  return `${text}\n\nSources:\n${answer.sources
    .slice(0, 10)
    .map((s) => `- ${s.title}: ${s.url}`)
    .join("\n")}`;
}

/** A Google search's address, as a Search Suggestions chip links to (Q424). */
export function isGoogleSearch(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      /^(www\.)?google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(u.hostname) &&
      u.pathname === "/search"
    );
  } catch {
    return false;
  }
}

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
