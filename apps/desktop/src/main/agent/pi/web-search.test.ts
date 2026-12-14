import { type Api, type AssistantMessage, createModels, type Model, type Models } from "@earendil-works/pi-ai";
import { googleProvider } from "@earendil-works/pi-ai/providers/google";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { expect, test } from "vitest";
import { devKey } from "../../dev-keys";
import { slow } from "../../test-wait";
import { piModel } from "./models";
import {
  canSearch,
  isGoogleSearch,
  mistralAnswer,
  providerSearch,
  searchResult,
  sourcesIn,
  suggestionsIn,
  withSearch,
} from "./web-search";

const hydrogen = piModel("gemini", "gemini-4-hydrogen")!;
const terra = piModel("openai", "gpt-6.1-terra")!;
const sol = piModel("openrouter", "openai/gpt-6.2-sol")!;
const neon = piModel("openrouter", "google/gemini-4-neon")!;
const large = piModel("mistral", "mistral-large-4")!;
const medium = piModel("mistral", "mistral-medium-3.5")!;
const devstral = piModel("mistral", "devstral-2512")!;

test("the request gets the provider's own search as its only tool", () => {
  expect(canSearch(hydrogen)).toBe(true);
  expect(canSearch(terra)).toBe(true);
  expect(
    withSearch("google-generative-ai", {
      model: "gemini-4-hydrogen",
      config: { systemInstruction: "x", toolConfig: { functionCallingConfig: { mode: "AUTO" } } },
    }),
  ).toEqual({ model: "gemini-4-hydrogen", config: { systemInstruction: "x", tools: [{ googleSearch: {} }] } });
  expect(
    withSearch("openai-responses", {
      model: "gpt-6.1-terra",
      include: ["reasoning.encrypted_content"],
      tool_choice: "auto",
    }),
  ).toEqual({
    model: "gpt-6.1-terra",
    tools: [{ type: "web_search" }],
    include: ["reasoning.encrypted_content", "web_search_call.action.sources"],
  });
});

test("the sources come from Google's grounding and from OpenAI's citations and searches", () => {
  expect(
    sourcesIn("google-generative-ai", {
      candidates: [
        {
          groundingMetadata: {
            groundingChunks: [
              { web: { uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/a", title: "nantes.fr" } },
              { retrievedContext: {} },
            ],
          },
        },
      ],
    }),
  ).toEqual([{ title: "nantes.fr", url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/a" }]);
  expect(
    sourcesIn("openai-responses", {
      type: "response.output_item.done",
      item: {
        type: "message",
        content: [
          { type: "output_text", annotations: [{ type: "url_citation", url: "https://www.nantes.fr/jardin" }] },
        ],
      },
    }),
  ).toEqual([{ title: "www.nantes.fr", url: "https://www.nantes.fr/jardin" }]);
  expect(
    sourcesIn("openai-responses", {
      type: "response.output_item.done",
      item: { type: "web_search_call", action: { sources: [{ url: "https://jardins.fr", title: "Jardins" }] } },
    }),
  ).toEqual([{ title: "Jardins", url: "https://jardins.fr" }]);
  expect(sourcesIn("openai-responses", { type: "response.output_text.delta" })).toEqual([]);
});

test("a search is a request of its own: its answer, its sources once each, its cost", async () => {
  const seen: { payload?: unknown; apiKey?: string; prompt?: string } = {};
  const models = {
    async completeSimple(model: Model<Api>, context, options) {
      seen.payload = await options?.onPayload?.({ model: model.id, config: {} }, model);
      seen.apiKey = options?.apiKey;
      seen.prompt = context.systemPrompt;
      const chunk = {
        candidates: [{ groundingMetadata: { groundingChunks: [{ web: { uri: "https://a.fr", title: "a.fr" } }] } }],
      };
      await options?.onProviderStreamEvent?.(chunk, model);
      await options?.onProviderStreamEvent?.(chunk, model);
      return {
        role: "assistant",
        content: [{ type: "text", text: "Ouvert de 8 h 30 à 18 h." }],
        stopReason: "stop",
        usage: { cost: { total: 0.002 } },
      } as AssistantMessage;
    },
  } as Pick<Models, "completeSimple"> as Models;
  const found = await providerSearch({ models, model: hydrogen, apiKey: "k", query: "horaires" });
  expect(seen.payload).toEqual({ model: "gemini-4-hydrogen", config: { tools: [{ googleSearch: {} }] } });
  expect(seen.apiKey).toBe("k");
  expect(seen.prompt).toMatch(/Search the web/);
  expect(found).toEqual({
    text: "Ouvert de 8 h 30 à 18 h.",
    sources: [{ title: "a.fr", url: "https://a.fr" }],
    cost: 0.002,
  });
  expect(searchResult(found)).toBe("Ouvert de 8 h 30 à 18 h.\n\nSources:\n- a.fr: https://a.fr");
});

test("a refused search fails the tool call, which the agent reads", async () => {
  const models = {
    async completeSimple() {
      return {
        role: "assistant",
        content: [],
        stopReason: "error",
        errorMessage: "403 web_search not allowed",
      } as unknown as AssistantMessage;
    },
  } as unknown as Models;
  await expect(providerSearch({ models, model: terra, query: "x" })).rejects.toThrow(/web_search not allowed/);
});

// With the maker's real Gemini key, when asked: SPAKA_REAL_PI=1 and GEMINI_API_KEY set in
// the terminal or in the repository's .env (Q438), never printed.
const real = process.env.SPAKA_REAL_PI === "1";
test.skipIf(!real)(
  "Google Search answers with its sources, with a real Gemini key",
  async () => {
    const key = devKey("GEMINI_API_KEY");
    if (!key)
      throw new Error(
        "Set GEMINI_API_KEY in the terminal or in the repository's .env to run this check with a real Gemini.",
      );
    const models = createModels({ authContext: { env: async () => undefined, fileExists: async () => false } });
    models.setProvider(googleProvider());
    const started = Date.now();
    const found = await providerSearch({
      models,
      model: hydrogen,
      apiKey: key,
      query: "Horaires d'ouverture du Jardin des Plantes de Nantes en novembre",
    });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const said = found.text.slice(0, 200).replace(/\n/g, " ");
    process.stdout.write(`[search] ${seconds} s, ${found.sources.length} sources, cost ${found.cost}: ${said}\n`);
    expect(found.text).toMatch(/\d/);
    expect(found.sources.length).toBeGreaterThan(0);
  },
  slow(60_000),
);

// With the author's real OpenRouter and Mistral keys, when asked (Q438, Q763).
for (const [name, model, keyName] of [
  ["OpenRouter's web plugin, for GPT-6.2 Sol", sol, "OPENROUTER_API_KEY"],
  ["Mistral's web_search, for Mistral Medium 3.5", medium, "MISTRAL_API_KEY"],
  ["Mistral's web_search, for Mistral Large 4, which cites nothing in its answer", large, "MISTRAL_API_KEY"],
] as const)
  test.skipIf(!real)(
    `${name} answers with its sources, with a real key`,
    async () => {
      const key = devKey(keyName);
      if (!key) throw new Error(`Set ${keyName} in the terminal or in the repository's .env to run this check.`);
      const models = createModels({ authContext: { env: async () => undefined, fileExists: async () => false } });
      models.setProvider(openrouterProvider());
      const started = Date.now();
      const found = await providerSearch({
        models,
        model,
        apiKey: key,
        query: "Horaires d'ouverture du Jardin des Plantes de Nantes",
      });
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      process.stdout.write(
        `[search] ${name}: ${seconds} s, ${found.sources.length} sources, cost ${found.cost.toFixed(4)}\n`,
      );
      expect(found.text).toMatch(/\d/);
      expect(found.sources.length).toBeGreaterThan(0);
    },
    slow(90_000),
  );

test("Google's Search Suggestions are kept for the maker, the last of the stream; OpenAI has none (Q424)", async () => {
  const chip = '<div class="container"><a class="chip" href="https://www.google.com/search?q=jardin">jardin</a></div>';
  const event = (html: string) => ({
    candidates: [{ groundingMetadata: { searchEntryPoint: { renderedContent: html }, groundingChunks: [] } }],
  });
  expect(suggestionsIn("google-generative-ai", event(chip))).toBe(chip);
  expect(suggestionsIn("google-vertex", event(chip))).toBe(chip);
  expect(suggestionsIn("google-generative-ai", event("  "))).toBeUndefined();
  expect(suggestionsIn("openai-responses", event(chip))).toBeUndefined();
  const models = {
    async completeSimple(model: Model<Api>, _context, options) {
      await options?.onProviderStreamEvent?.(event(chip), model);
      await options?.onProviderStreamEvent?.({ candidates: [{}] }, model);
      return {
        role: "assistant",
        content: [{ type: "text", text: "Ouvert." }],
        stopReason: "stop",
      } as AssistantMessage;
    },
  } as Pick<Models, "completeSimple"> as Models;
  const found = await providerSearch({ models, model: hydrogen, query: "jardin" });
  expect(found.suggestions).toBe(chip);
  // What the agent reads is unchanged: the suggestions are the maker's.
  expect(searchResult(found)).toBe("Ouvert.");
});

test("OpenRouter and Mistral search, Devstral 2 by Mistral Medium 3.5 (Q763)", async () => {
  expect([sol, neon, large, medium, devstral].map(canSearch)).toEqual([true, true, true, true, true]);
  let asked: unknown;
  const get = (async (_url: string, init: RequestInit) => {
    asked = JSON.parse(init.body as string).model;
    return new Response(JSON.stringify(MEDIUM_ANSWER), { status: 200 });
  }) as typeof fetch;
  await providerSearch({ models: {} as Models, model: devstral, apiKey: "k", query: "x", fetch: get });
  expect(asked).toBe("mistral-medium-3.5");
  // OpenRouter's Claude models come in Anthropic's shape, where its web plugin is not read this way.
  expect(canSearch({ ...sol, api: "anthropic-messages" })).toBe(false);
});

test("OpenRouter: its web plugin in place of the tools, the sources from the stream's citations", () => {
  expect(
    withSearch("openrouter", { model: "openai/gpt-6.2-sol", tools: [{}], tool_choice: "auto", stream: true }),
  ).toEqual({
    model: "openai/gpt-6.2-sol",
    stream: true,
    plugins: [{ id: "web", max_results: 5 }],
  });
  // A chunk as OpenRouter streamed it to Gemini 4 Neon in the probe, its page's content cut short.
  const chunk = {
    choices: [
      {
        index: 0,
        delta: {
          role: "assistant",
          content: "",
          annotations: [
            {
              type: "url_citation",
              url_citation: {
                url: "https://metropole.nantes.fr/lieu/jardin-des-plantes",
                title: "Jardin des Plantes | Nantes, ville et métropole",
                start_index: 0,
                end_index: 0,
                content: "# Jardin des Plantes",
              },
            },
          ],
        },
      },
    ],
  };
  expect(sourcesIn("openrouter", chunk)).toEqual([
    {
      title: "Jardin des Plantes | Nantes, ville et métropole",
      url: "https://metropole.nantes.fr/lieu/jardin-des-plantes",
    },
  ]);
  // The same chunk read as plain chat completions names nothing: the search is OpenRouter's.
  expect(sourcesIn("openai-completions", chunk)).toEqual([]);
});

test("an OpenRouter search goes through pi-ai with the plugin, at low effort", async () => {
  const seen: { payload?: unknown; reasoning?: unknown } = {};
  const models = {
    async completeSimple(model: Model<Api>, _context, options) {
      seen.payload = await options?.onPayload?.({ model: model.id, tools: [] }, model);
      seen.reasoning = options?.reasoning;
      await options?.onProviderStreamEvent?.(
        { choices: [{ delta: { annotations: [{ type: "url_citation", url_citation: { url: "https://a.fr" } }] } }] },
        model,
      );
      return { role: "assistant", content: [{ type: "text", text: "8 h 30" }], stopReason: "stop" } as AssistantMessage;
    },
  } as Pick<Models, "completeSimple"> as Models;
  const found = await providerSearch({ models, model: sol, apiKey: "k", query: "horaires" });
  expect(seen).toEqual({
    payload: { model: "openai/gpt-6.2-sol", plugins: [{ id: "web", max_results: 5 }] },
    reasoning: "low",
  });
  expect(found.sources).toEqual([{ title: "a.fr", url: "https://a.fr" }]);
});

// Mistral's Conversations API, as it answered Medium 3.5 and Large 4 in the probe, cut short.
const MEDIUM_ANSWER = {
  outputs: [
    { type: "tool.execution", name: "web_search", info: { result: "{}" } },
    {
      type: "message.output",
      content: [
        { type: "text", text: "Rue Stanislas Baudry, 44000 Nantes." },
        {
          type: "tool_reference",
          tool: "web_search",
          title: "Le Jardin des Plantes",
          url: "https://www.petitfute.com/jardin",
        },
        {
          type: "tool_reference",
          tool: "web_search",
          title: "Le Jardin des Plantes",
          url: "https://www.petitfute.com/jardin",
        },
        { type: "text", text: " De 8 h 30 à 18 h." },
      ],
    },
  ],
  usage: { prompt_tokens: 810, completion_tokens: 177, connector_tokens: 6696, connectors: { web_search: 1 } },
};
const LARGE_ANSWER = {
  outputs: [
    { type: "message.output", content: [{ type: "thinking", thinking: [{ type: "text", text: "Je cherche." }] }] },
    {
      type: "tool.execution",
      name: "web_search",
      info: {
        result: JSON.stringify({
          "search-result://pxM6E7Ce": {
            url: "https://fr.wikipedia.org/wiki/Jardin_des_plantes_de_Nantes",
            title: "Jardin des plantes de Nantes",
          },
        }),
      },
    },
    { type: "message.output", content: [{ type: "text", text: "Rue Stanislas Baudry." }] },
  ],
  usage: { prompt_tokens: 793, completion_tokens: 1078 },
};

test("Mistral: the answer, its cited sources once each, else its searches' results; the tokens' cost", () => {
  const found = mistralAnswer(medium, MEDIUM_ANSWER);
  expect(found.text).toBe("Rue Stanislas Baudry, 44000 Nantes. De 8 h 30 à 18 h.");
  expect(found.sources).toEqual([{ title: "Le Jardin des Plantes", url: "https://www.petitfute.com/jardin" }]);
  expect(found.cost).toBeCloseTo((810 * 1.5 + 177 * 7.5) / 1_000_000, 8);
  // Large 4 cites nothing in its answer: its searches' results stand for its sources.
  expect(mistralAnswer(large, LARGE_ANSWER).sources).toEqual([
    { title: "Jardin des plantes de Nantes", url: "https://fr.wikipedia.org/wiki/Jardin_des_plantes_de_Nantes" },
  ]);
});

test("a Mistral search is Spaka's own request to the Conversations API, with the web_search tool", async () => {
  const sent: { url?: string; auth?: string; body?: Record<string, unknown> } = {};
  const get = (async (url: string, init: RequestInit) => {
    sent.url = url;
    sent.auth = (init.headers as Record<string, string>).authorization;
    sent.body = JSON.parse(init.body as string);
    return new Response(JSON.stringify(MEDIUM_ANSWER), { status: 200 });
  }) as typeof fetch;
  const models = {} as Models;
  const found = await providerSearch({ models, model: medium, apiKey: "k", query: "horaires", fetch: get });
  expect(sent).toMatchObject({
    url: "https://api.mistral.ai/v1/conversations",
    auth: "Bearer k",
    body: { model: "mistral-medium-3.5", inputs: "horaires", tools: [{ type: "web_search" }], store: false },
  });
  expect(found.sources).toHaveLength(1);
  const refused = (async () =>
    new Response(JSON.stringify({ message: "Model devstral-2512 is currently not in use." }), {
      status: 400,
    })) as unknown as typeof fetch;
  await expect(providerSearch({ models, model: large, apiKey: "k", query: "x", fetch: refused })).rejects.toThrow(
    /not in use/,
  );
  const invalid = (async () =>
    new Response(JSON.stringify({ detail: [{ loc: ["body", "inputs"], msg: "Field required" }] }), {
      status: 422,
    })) as unknown as typeof fetch;
  await expect(providerSearch({ models, model: large, apiKey: "k", query: "x", fetch: invalid })).rejects.toThrow(
    /Field required/,
  );
  const cut = (async () => new Response("<html>Bad gateway", { status: 200 })) as unknown as typeof fetch;
  await expect(providerSearch({ models, model: large, apiKey: "k", query: "x", fetch: cut })).rejects.toThrow(
    /not JSON/,
  );
});

test("only a Google search's address opens outside the app", () => {
  expect(isGoogleSearch("https://www.google.com/search?q=jardin")).toBe(true);
  expect(isGoogleSearch("https://www.google.fr/search?q=jardin")).toBe(true);
  expect(isGoogleSearch("https://www.google.co.uk/search?q=garden")).toBe(true);
  expect(isGoogleSearch("http://www.google.com/search?q=x")).toBe(false);
  expect(isGoogleSearch("https://www.google.com.evil.example/search")).toBe(false);
  expect(isGoogleSearch("https://evil.example/search")).toBe(false);
  expect(isGoogleSearch("https://www.google.com/url?q=https://evil.example")).toBe(false);
  expect(isGoogleSearch("javascript:alert(1)")).toBe(false);
});
