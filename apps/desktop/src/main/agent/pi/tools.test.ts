import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { instructionsFor, withApplyPatch } from "../instructions";
import { spakaTools } from "../spaka-tools";
import { canonicalTool, type HarnessTool, piFileTools, piSpakaTools } from "./tools";
import { pageMarkdown } from "./web-fetch";

let dir: string;
let root: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-tools-"));
  root = join(dir, "site");
  mkdirSync(join(root, "pages"), { recursive: true });
  mkdirSync(join(dir, "skills/spaka/skills/datasources"), { recursive: true });
  writeFileSync(join(dir, "skills/spaka/skills/datasources/SKILL.md"), "# Datasources\n");
  writeFileSync(join(dir, "secret.txt"), "not yours");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function tools(family: "openai" | "gemini" = "openai") {
  const list = piFileTools({ root, readable: [join(dir, "skills")], family });
  const byName = new Map(list.map((t) => [t.name, t]));
  const call = async (name: string, input: Record<string, unknown>) => {
    const tool = byName.get(name) as HarnessTool;
    const result = await tool.execute("id", input);
    return result.content.map((c) => (c.type === "text" ? c.text : `[${c.mimeType}]`)).join("");
  };
  return { names: list.map((t) => t.name), call };
}

test("the file tools reach the project, and Read the skills too; nothing else", async () => {
  const { names, call } = tools();
  expect(names).toEqual(["Read", "Write", "Edit", "Glob", "Grep", "WebFetch"]);
  expect(await call("Write", { file_path: "pages/menu.liquid", content: "<h1>Menu</h1>\n<p>Tarte</p>" })).toBe(
    "Wrote pages/menu.liquid (2 lines).",
  );
  expect(await call("Write", { file_path: join(root, "data/team/emma.md"), content: "---\n---\n" })).toMatch(
    /data\/team\/emma\.md/,
  );
  expect(await call("Read", { file_path: "pages/menu.liquid", offset: 2 })).toBe("     2\t<p>Tarte</p>");
  expect(await call("Read", { file_path: join(dir, "skills/spaka/skills/datasources/SKILL.md") })).toBe(
    "     1\t# Datasources\n     2\t",
  );
  await expect(call("Read", { file_path: "../secret.txt" })).rejects.toThrow(/outside the project/);
  await expect(call("Write", { file_path: join(dir, "skills/spaka/x.md"), content: "x" })).rejects.toThrow(
    /outside the project/,
  );
  await expect(call("Write", { file_path: "/etc/x", content: "x" })).rejects.toThrow(/outside the project/);
  // A link that leads out of the project leads nowhere.
  symlinkSync(dir, join(root, "out"));
  await expect(call("Read", { file_path: "out/secret.txt" })).rejects.toThrow(/outside the project/);
});

test("the installed packages are read, never written: Write, Edit and Append refuse node_modules (ADR 0013)", async () => {
  const { call } = tools("gemini");
  mkdirSync(join(root, "node_modules/motion"), { recursive: true });
  writeFileSync(join(root, "node_modules/motion/README.md"), "# Motion\n");
  expect(await call("Read", { file_path: "node_modules/motion/README.md" })).toMatch(/# Motion/);
  for (const [name, input] of [
    ["Write", { file_path: "node_modules/motion/README.md", content: "x" }],
    ["Edit", { file_path: "node_modules/motion/README.md", old_string: "Motion", new_string: "x" }],
    ["Append", { file_path: join(root, "node_modules/new.js"), content: "x" }],
  ] as const)
    await expect(call(name, input)).rejects.toThrow(/is in node_modules, where Spaka installs the website's packages/);
  expect(readFileSync(join(root, "node_modules/motion/README.md"), "utf8")).toBe("# Motion\n");
  // A file merely named like it is the maker's.
  expect(await call("Write", { file_path: "pages/node_modules.liquid", content: "x" })).toMatch(/^Wrote/);
});

test("Edit replaces a text found once; Glob and Grep search the project", async () => {
  const { call } = tools();
  writeFileSync(join(root, "pages/index.liquid"), "<p>A</p>\n<p>A</p>\n<p>B</p>\n");
  await call("Read", { file_path: "pages/index.liquid" });
  await expect(
    call("Edit", { file_path: "pages/index.liquid", old_string: "<p>A</p>", new_string: "<p>C</p>" }),
  ).rejects.toThrow(/appears 2 times/);
  await expect(
    call("Edit", { file_path: "pages/index.liquid", old_string: "<p>Z</p>", new_string: "" }),
  ).rejects.toThrow(/not in/);
  await call("Edit", { file_path: "pages/index.liquid", old_string: "<p>B</p>", new_string: "<p>$&B</p>" });
  await call("Edit", {
    file_path: "pages/index.liquid",
    old_string: "<p>A</p>",
    new_string: "<p>C</p>",
    replace_all: true,
  });
  expect(readFileSync(join(root, "pages/index.liquid"), "utf8")).toBe("<p>C</p>\n<p>C</p>\n<p>$&B</p>\n");
  expect(await call("Glob", { pattern: "pages/*.liquid" })).toBe("pages/index.liquid");
  expect(await call("Grep", { pattern: "\\$&B", glob: "*.liquid", output_mode: "content" })).toBe(
    "pages/index.liquid:3:<p>$&B</p>",
  );
  expect(await call("Grep", { pattern: "\\$&B" })).toBe("Found 1 file\npages/index.liquid");
});

test("Gemini's Append adds the next part of a long file", async () => {
  const { names, call } = tools("gemini");
  expect(names).toContain("Append");
  await call("Write", { file_path: "pages/index.liquid", content: "<header></header>\n" });
  await call("Append", { file_path: "pages/index.liquid", content: "<footer></footer>\n" });
  expect(readFileSync(join(root, "pages/index.liquid"), "utf8")).toBe("<header></header>\n<footer></footer>\n");
});

test("WebSearch is the provider's search, when the model's provider has one", async () => {
  const asked: string[] = [];
  const list = piFileTools({
    root,
    readable: [],
    family: "openai",
    search: async (query) => {
      asked.push(query);
      return "Ouvert de 8 h 30 à 18 h.\n\nSources:\n- nantes.fr: https://nantes.fr/jardin";
    },
  });
  expect(list.map((t) => t.name)).toEqual(["Read", "Write", "Edit", "Glob", "Grep", "WebSearch", "WebFetch"]);
  const search = list.find((t) => t.name === "WebSearch")!;
  expect(search.executionMode).toBe("parallel");
  const result = await search.execute("id", { query: " horaires du Jardin des Plantes de Nantes " });
  expect(asked).toEqual(["horaires du Jardin des Plantes de Nantes"]);
  expect(result.content).toEqual([{ type: "text", text: expect.stringContaining("Sources:\n- nantes.fr") }]);
  await expect(search.execute("id", { query: " " })).rejects.toThrow(/what to search for/);
});

test("reads run together; a reply that changes the project runs in order", () => {
  const modes = Object.fromEntries(
    piFileTools({ root, readable: [], family: "gemini" }).map((t) => [t.name, t.executionMode]),
  );
  expect(modes).toMatchObject({ Read: "parallel", Grep: "parallel", Write: "sequential", Append: "sequential" });
  const spaka = piSpakaTools(
    spakaTools({
      look: async () => ({ route: "/", errors: [], notes: [] }),
      findBlocks: () => [],
      findImages: async () => "",
      useImage: async () => "",
      useBlocks: () => "",
      choosePages: async () => "",
      addPackage: async () => "",
      removePackage: async () => "",
      askSecret: async () => "",
      savePalette: async () => "",
      resetDatabase: async () => "",
      runTask: async () => "",
      kit: { get: () => "daisyui" as const, set: async () => "" },
    }),
  );
  expect(Object.fromEntries(spaka.map((t) => [t.name, t.executionMode]))).toMatchObject({
    find_images: "parallel",
    use_image: "sequential",
    use_block: "sequential",
  });
});

test("Spaka's tools keep their short names for the model, and the SDK's names for the app", async () => {
  const defs = spakaTools({
    look: async () => ({ route: "/", errors: [], notes: [] }),
    findBlocks: () => [],
    findImages: async (q) => `images of ${q}`,
    useImage: async () => "",
    useBlocks: () => "",
    choosePages: async () => "",
    addPackage: async () => "",
    removePackage: async () => "",
    askSecret: async () => "",
    savePalette: async () => "",
    resetDatabase: async () => "",
    runTask: async () => "",
    kit: { get: () => "daisyui" as const, set: async () => "" },
  });
  const harness = piSpakaTools(defs);
  expect(harness.map((t) => t.name)).toEqual([
    "find_blocks",
    "use_block",
    "find_images",
    "use_image",
    "add_package",
    "remove_package",
    "save_palette",
    "ask_secret",
    "set_kit",
    "reset_database",
    "run_task",
    "choose_pages",
    "look_at_preview",
  ]);
  const images = harness.find((t) => t.name === "find_images")!;
  expect((images.parameters as { required: string[] }).required).toEqual(["query"]);
  expect((await images.execute("id", { query: "roses" })).content).toEqual([{ type: "text", text: "images of roses" }]);
  // A look takes a screen and steps (Q315, Q317), each step read before the look.
  const look = harness.find((t) => t.name === "look_at_preview")!;
  const props = (look.parameters as { properties: Record<string, { enum?: string[]; items?: unknown }> }).properties;
  expect(Object.keys(props)).toEqual(["route", "screen", "steps", "at", "fresh"]);
  expect(props.screen!.enum).toEqual(["desktop", "tablet", "phone"]);
  expect(props.steps!.items).toMatchObject({
    properties: { action: { enum: ["hover", "click", "scroll", "press", "type"] } },
    required: ["action"],
  });
  expect((await look.execute("id", { steps: [{ action: "press", key: "F13" }] })).content).toEqual([
    { type: "text", text: 'Step 1: the key "F13" is not one Spaka can press.' },
  ]);
  expect((await look.execute("id", { route: "/" })).content).toEqual([
    { type: "text", text: "Page: /.\n\nNo errors in the page." },
  ]);
  const spaka = new Set(defs.map((d) => d.name));
  expect(canonicalTool("look_at_preview", spaka)).toBe("mcp__spaka__look_at_preview");
  expect(canonicalTool("Write", spaka)).toBe("Write");
});

test("the harness's instructions: Claude's rules with its own tools, long files in parts for Gemini, skills as files", () => {
  const claude = instructionsFor("short");
  expect(claude).toContain("never MultiEdit");
  const openai = instructionsFor("short", "openai", [
    { name: "datasources", description: "The format.", file: "/s/SKILL.md" },
  ]);
  expect(openai).not.toContain("MultiEdit");
  expect(openai).toContain("WebSearch and WebFetch read it");
  expect(openai).not.toContain("Writing long files");
  expect(openai).toContain("- datasources: The format. (/s/SKILL.md)");
  const gemini = instructionsFor("short", "gemini");
  expect(gemini).toContain("# Writing long files");
  expect(gemini).toContain("then Append with each following 25 lines");
  expect(gemini).not.toContain("# Skills");
  // A provider without a search of its own: WebFetch alone is named (Q417).
  const without = instructionsFor("short", "openai", [], false);
  expect(without).not.toContain("WebSearch");
  expect(without).toContain("WebFetch reads it (this model has no web search)");
  expect(without).toContain("never another site's texts");
});

test("a page as rough Markdown: its title, headings, links and lists, without its scripts", () => {
  expect(
    pageMarkdown(
      '<html><head><title>Fleur &amp; Loire</title></head><body><script>x()</script><h1>Bouquets</h1><p>Du <b>jour</b>, <a href="/carte">la carte</a></p><ul><li>Roses</li><li>Pivoines</li></ul></body></html>',
      new URL("https://fleur.example/"),
    ),
  ).toBe(
    "# Fleur & Loire\n\n# Bouquets\n\nDu **jour**, [la carte](https://fleur.example/carte)\n\n- Roses\n- Pivoines",
  );
});

test("the shell tool is Bash, or PowerShell on Windows as Claude's is (Q606)", () => {
  const env = () => ({});
  const bash = piFileTools({
    root,
    readable: [],
    family: "openai",
    shell: { place: { projectDir: root, readable: [] }, env },
  });
  expect(bash.map((t) => t.name)).toContain("Bash");
  const windows = { confine: async () => ["x", []] as [string, string[]], powershell: "powershell.exe", tmp: root };
  const list = piFileTools({
    root,
    readable: [],
    family: "openai",
    shell: { place: { projectDir: root, readable: [], windows }, env },
  });
  const tool = list.find((t) => t.name === "PowerShell");
  expect(tool?.description).toContain("download with node");
  expect(list.map((t) => t.name)).not.toContain("Bash");
});

test("generate_image is among Spaka's tools only with an account that generates images, and plan mode refuses it (Q423)", async () => {
  const base = {
    look: async () => ({ route: "/", errors: [], notes: [] }),
    findBlocks: () => [],
    findImages: async () => "",
    useImage: async () => "",
    useBlocks: () => "",
    choosePages: async () => "",
    addPackage: async () => "",
    removePackage: async () => "",
    askSecret: async () => "",
    savePalette: async () => "",
    resetDatabase: async () => "",
    runTask: async () => "",
    kit: { get: () => "daisyui" as const, set: async () => "" },
  };
  expect(spakaTools(base).map((d) => d.name)).not.toContain("generate_image");
  const asked: unknown[] = [];
  const defs = spakaTools({
    ...base,
    generateImage: async (input) => {
      asked.push(input);
      return "Generated and added as /media/linen.webp";
    },
  });
  const tool = piSpakaTools(defs).find((t) => t.name === "generate_image")!;
  expect(tool.executionMode).toBe("sequential");
  const result = await tool.execute("id", { prompt: "Linen", aspect: "16:9", name: "linen", alt: "Lin" });
  expect(result.content).toEqual([{ type: "text", text: "Generated and added as /media/linen.webp" }]);
  expect(asked).toEqual([{ prompt: "Linen", aspect: "16:9", name: "linen", alt: "Lin" }]);
  await expect(tool.execute("id", { prompt: "x", aspect: "2:1", name: "a", alt: "" })).rejects.toThrow();
  const { PLAN_WRITERS, readsOnly } = await import("../questions");
  expect(PLAN_WRITERS.has("mcp__spaka__generate_image")).toBe(true);
  expect(readsOnly("mcp__spaka__generate_image")).toBe(false);
});

test("title_turn is among Spaka's tools only for a website connected to a git repository, and keeps the title (Q726)", async () => {
  const base = {
    look: async () => ({ route: "/", errors: [], notes: [] }),
    findBlocks: () => [],
    findImages: async () => "",
    useImage: async () => "",
    useBlocks: () => "",
    choosePages: async () => "",
    addPackage: async () => "",
    removePackage: async () => "",
    askSecret: async () => "",
    savePalette: async () => "",
    resetDatabase: async () => "",
    runTask: async () => "",
    kit: { get: () => "daisyui" as const, set: async () => "" },
  };
  expect(spakaTools(base).map((d) => d.name)).not.toContain("title_turn");
  const titles: string[] = [];
  const tool = piSpakaTools(
    spakaTools({
      ...base,
      titleTurn: (title) => {
        titles.push(title);
        return "This turn's commit will have that title.";
      },
    }),
  ).find((t) => t.name === "title_turn")!;
  expect(tool.description).toContain("in the imperative");
  expect((await tool.execute("id", { title: "Add a pricing page" })).content).toEqual([
    { type: "text", text: "This turn's commit will have that title." },
  ]);
  expect(titles).toEqual(["Add a pricing page"]);
  const { readsOnly } = await import("../questions");
  expect(readsOnly("mcp__spaka__title_turn")).toBe(false);
});

test("set_kit sets the kit, and an app's agent still finds and places blocks: its kit's (Q715, Q717)", async () => {
  let kit: "daisyui" | "basecoat" = "daisyui";
  const defs = spakaTools({
    look: async () => ({ route: "/", errors: [], notes: [] }),
    findBlocks: () => [],
    findImages: async () => "",
    useImage: async () => "",
    useBlocks: () => "placed",
    choosePages: async () => "",
    addPackage: async () => "",
    removePackage: async () => "",
    askSecret: async () => "",
    savePalette: async () => "",
    resetDatabase: async () => "",
    runTask: async () => "",
    kit: {
      get: () => kit,
      set: async (k) => {
        kit = k;
        return `now ${k}`;
      },
    },
  });
  const tool = (name: string) => defs.find((d) => d.name === name)!;
  expect(await tool("use_block").run({ page: "pages/index.liquid", blocks: [] })).toEqual([
    { type: "text", text: "placed" },
  ]);
  expect(await tool("set_kit").run({ kit: "basecoat" })).toEqual([{ type: "text", text: "now basecoat" }]);
  expect(await tool("use_block").run({ page: "pages/index.liquid", blocks: [] })).toEqual([
    { type: "text", text: "placed" },
  ]);
});

test("the apply_patch trial: apply_patch in place of Write and Edit, all of a patch or nothing", async () => {
  const list = piFileTools({ root, readable: [], family: "openai", applyPatch: true });
  expect(list.map((t) => t.name)).toEqual(["Read", "apply_patch", "Glob", "Grep", "WebFetch"]);
  const patch = list.find((t) => t.name === "apply_patch") as HarnessTool;
  expect(patch.constrainedSampling).toMatchObject({ type: "grammar" });
  const run = async (input: string) =>
    (await patch.execute("id", { input })).content.map((c) => (c.type === "text" ? c.text : "")).join("");
  writeFileSync(join(root, "theme.css"), ":root {\n  --color-primary: #224;\n}\n");
  expect(
    await run(
      "*** Begin Patch\n*** Add File: pages/about.liquid\n+<h1>About</h1>\n*** Update File: theme.css\n-  --color-primary: #224;\n+  --color-primary: #a33;\n*** End Patch",
    ),
  ).toBe("Done:\nA pages/about.liquid\nM theme.css");
  expect(readFileSync(join(root, "pages/about.liquid"), "utf8")).toBe("<h1>About</h1>\n");
  expect(readFileSync(join(root, "theme.css"), "utf8")).toContain("#a33");
  // A change that does not apply writes nothing, not even the file added before it.
  await expect(
    run("*** Begin Patch\n*** Add File: pages/new.liquid\n+x\n*** Update File: theme.css\n-nothing\n+y\n*** End Patch"),
  ).rejects.toThrow(/not in the file/);
  expect(() => readFileSync(join(root, "pages/new.liquid"))).toThrow();
  await expect(run("*** Begin Patch\n*** Add File: ../out.txt\n+x\n*** End Patch")).rejects.toThrow(
    /outside the project/,
  );
  await expect(run("*** Begin Patch\n*** Add File: node_modules/x/a.js\n+x\n*** End Patch")).rejects.toThrow(
    /node_modules/,
  );
  expect(await run("*** Begin Patch\n*** Delete File: pages/about.liquid\n*** End Patch")).toBe(
    "Done:\nD pages/about.liquid",
  );
  // Claude's and Gemini's tools are untouched by the trial's absence.
  expect(piFileTools({ root, readable: [], family: "gemini" }).map((t) => t.name)).not.toContain("apply_patch");
});

test("the apply_patch trial's instructions say apply_patch where GPT's say Write and Edit", () => {
  const text = withApplyPatch(instructionsFor("short", "openai"));
  expect(text).toMatch(/Write files with apply_patch/);
  expect(text).not.toMatch(/single Write call/);
});
