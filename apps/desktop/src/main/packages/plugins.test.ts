// Plugins (ADR 0020): the `spaka` field read, a version recognized as
// Spaka's own, a plugin read from node_modules, its note as a skill, and what
// the agent is told when one is added (Q638, Q656-Q658); its settings, the
// secrets it keeps from the server and its setup module (Q662-Q664).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  declaredSecrets,
  installedPlugin,
  installedPlugins,
  isSpakaRelease,
  keptFromServer,
  type Plugin,
  pluginAddedText,
  pluginSkill,
  pluginSkillName,
  readPluginField,
} from "./plugins";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A website whose node_modules holds the given packages, each its package.json and other files. */
function site(packages: Record<string, { json: Record<string, unknown>; files?: Record<string, string> }>) {
  const root = mkdtempSync(join(tmpdir(), "spaka-plugins-"));
  made.push(root);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ dependencies: Object.fromEntries(Object.keys(packages).map((name) => [name, "1.0.0"])) }),
  );
  for (const [name, { json, files = {} }] of Object.entries(packages)) {
    const dir = join(root, "node_modules", ...name.split("/"));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, version: "1.0.0", ...json }));
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(dir, path, ".."), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  }
  return root;
}

const EMAIL = {
  gives: "Sends e-mail from the website's server modules.",
  secrets: [
    { name: "RESEND_API_KEY", purpose: "Resend's API key.", where: "In Resend: API Keys.", optional: true },
    { name: "EMAIL_FROM", purpose: "The address e-mails are sent from." },
  ],
  agent: "docs/AGENT.md",
};

test("the spaka field: what it gives, its secrets, the path of its note", () => {
  expect(readPluginField({ ...EMAIL, gives: " Sends e-mail from the website's server modules. " })).toEqual(EMAIL);
  expect(readPluginField({ gives: "x", secrets: [{ name: "A", purpose: "a", optional: false }] })).toEqual({
    gives: "x",
    secrets: [{ name: "A", purpose: "a" }],
  });
  expect(readPluginField("email")).toEqual({ problems: ["spaka must be an object: { gives, secrets, agent }."] });
  expect(
    readPluginField({
      gives: "x".repeat(161),
      secrets: [
        { name: "key", purpose: "" },
        { name: "A", purpose: "a", where: " ", optional: "yes" },
        { name: "A", purpose: "a" },
      ],
      agent: "/etc/passwd",
    }),
  ).toEqual({
    problems: [
      "spaka.gives is longer than 160 characters.",
      "spaka.secrets[0].name must be capitals, digits and underscores: RESEND_API_KEY.",
      "spaka.secrets[0].purpose must say what the secret is for.",
      "spaka.secrets[1].where, when given, must say where to find it.",
      "spaka.secrets[1].optional must be true or false.",
      "spaka.secrets names A twice.",
      "spaka.agent must be the path of a Markdown file inside the package, such as AGENT.md.",
    ],
  });
  expect(readPluginField({ gives: "x", agent: "../outside.md" })).toHaveProperty("problems");
  expect(readPluginField({ gives: "x", secrets: "A" })).toEqual({ problems: ["spaka.secrets must be a list."] });
});

test("a version is Spaka's only under @get-spaka, with a provenance, from get-spaka/plugins (Q638)", () => {
  const provenance = { attestations: { provenance: { predicateType: "https://slsa.dev/provenance/v1" } } };
  const ours = "git+https://github.com/get-spaka/plugins.git";
  expect(isSpakaRelease("@get-spaka/email", { repository: { url: ours }, dist: provenance })).toBe(true);
  expect(
    isSpakaRelease("@get-spaka/email", { repository: "git://github.com/get-spaka/plugins.git", dist: provenance }),
  ).toBe(true);
  expect(isSpakaRelease("@get-spaka/email", { repository: { url: ours } })).toBe(false);
  expect(isSpakaRelease("@get-spaka/email", { repository: "github:someone/plugins", dist: provenance })).toBe(false);
  expect(isSpakaRelease("@get-spakaa/email", { repository: { url: ours }, dist: provenance })).toBe(false);
  expect(isSpakaRelease("email", { repository: { url: ours }, dist: provenance })).toBe(false);
  expect(isSpakaRelease("@get-spaka/email", undefined)).toBe(false);
});

test("the website's plugins, read from node_modules: only @get-spaka, with a field that reads", () => {
  const root = site({
    "@get-spaka/email": { json: { spaka: EMAIL }, files: { "docs/AGENT.md": "\nUse send().\n" } },
    "@get-spaka/broken": { json: { spaka: { gives: "" } } },
    "@get-spaka/plain": { json: {} },
    "@someone/plugin": { json: { spaka: { gives: "Not Spaka's." } } },
    nanoid: { json: {} },
  });
  expect(installedPlugins(root)).toEqual([
    {
      name: "@get-spaka/email",
      version: "1.0.0",
      gives: EMAIL.gives,
      secrets: EMAIL.secrets,
      note: "Use send().",
    },
  ]);
  expect(installedPlugin(root, "@someone/plugin")).toBeUndefined();
  expect(installedPlugin(root, "@get-spaka/missing")).toBeUndefined();
});

test("a note too large is left out, the plugin kept", () => {
  const root = site({
    "@get-spaka/big": {
      json: { spaka: { gives: "Big.", agent: "AGENT.md" } },
      files: { "AGENT.md": "x".repeat(21_000) },
    },
  });
  expect(installedPlugin(root, "@get-spaka/big")).toEqual({
    name: "@get-spaka/big",
    version: "1.0.0",
    gives: "Big.",
    secrets: [],
  });
});

const hello: Plugin = {
  name: "@get-spaka/hello",
  version: "0.1.0",
  gives: "A greeting, to try plugins.",
  secrets: [
    { name: "HELLO_GREETING", purpose: "The word the website greets with." },
    { name: "HELLO_SHOUT", purpose: "Whether to shout.", optional: true },
  ],
  note: "Use greet(name, env).",
};

test("a plugin's note becomes a skill of the website's agent", () => {
  expect(pluginSkillName("@get-spaka/email")).toBe("get-spaka-email");
  expect(pluginSkill(hello)).toEqual({
    name: "get-spaka-hello",
    description:
      "How to use the plugin @get-spaka/hello, installed in this website: A greeting, to try plugins. Read it before writing a server module that uses it.",
    text: '---\nname: get-spaka-hello\ndescription: "How to use the plugin @get-spaka/hello, installed in this website: A greeting, to try plugins. Read it before writing a server module that uses it."\n---\n\nUse greet(name, env).\n\nIts secrets, which the modules read from env: HELLO_GREETING (The word the website greets with), HELLO_SHOUT (Whether to shout; optional). Ask for one with ask_secret, never in the conversation.\n',
  });
  expect(pluginSkill({ ...hello, note: undefined })).toBeUndefined();
});

test("what the agent is told when a plugin is added: its secrets as they went, the optional ones, its note (Q658)", () => {
  expect(pluginAddedText(hello, { HELLO_GREETING: true })).toBe(
    [
      "@get-spaka/hello is one of Spaka's plugins: A greeting, to try plugins.",
      "Its secret HELLO_GREETING is given: modules read it as env.HELLO_GREETING.",
      "It can also use HELLO_SHOUT (Whether to shout): ask for it with ask_secret when the maker wants what it brings.",
      "How to use it, from the plugin:\n\nUse greet(name, env).",
    ].join("\n\n"),
  );
  expect(pluginAddedText({ ...hello, secrets: [hello.secrets[0]!], note: undefined }, {})).toBe(
    "@get-spaka/hello is one of Spaka's plugins: A greeting, to try plugins.\n\nSpaka asked the maker for its secret HELLO_GREETING, which they did not give: the plugin needs it, so tell them they can give it in the website's settings, in Secrets.",
  );
});

const POSTMARK = {
  gives: "Sends e-mail from the website's server modules.",
  secrets: [
    { name: "POSTMARK_SERVER_TOKEN", purpose: "Postmark's server token, to send.", optional: true },
    { name: "POSTMARK_ACCOUNT_TOKEN", purpose: "Postmark's account token.", optional: true, server: false },
  ],
  settings: [
    { name: "EMAIL_FROM", label: "Sent from", purpose: "The address e-mails come from.", default: "hello@{domain}" },
  ],
  setup: "dist/setup.js",
  agent: "AGENT.md",
};

test("its settings, the secrets kept from the server and its setup module (Q662-Q664)", () => {
  expect(readPluginField(POSTMARK)).toEqual(POSTMARK);
  expect(
    readPluginField({
      gives: "x",
      secrets: [{ name: "A", purpose: "a", server: "no" }],
      settings: [
        { name: "A", label: "", purpose: "" },
        { name: "from", label: "x".repeat(41), purpose: "p", default: 3 },
      ],
      setup: "../setup.js",
    }),
  ).toEqual({
    problems: [
      "spaka.secrets[0].server must be true or false.",
      "spaka.settings[0].label must name it in at most 40 characters.",
      "spaka.settings[0].purpose must say what the setting is for.",
      "spaka.settings names A twice, or as a secret too.",
      "spaka.settings[1].name must be capitals, digits and underscores: EMAIL_FROM.",
      "spaka.settings[1].label must name it in at most 40 characters.",
      "spaka.settings[1].default, when given, must be text of at most 200 characters.",
      "spaka.setup must be the path of a JavaScript module inside the package, such as dist/setup.js.",
    ],
  });
  // `"server": true` is the same as saying nothing.
  expect(readPluginField({ gives: "x", secrets: [{ name: "A", purpose: "a", server: true }] })).toEqual({
    gives: "x",
    secrets: [{ name: "A", purpose: "a" }],
  });
});

test("a secret kept from the server: never told as env, listed as kept", () => {
  const root = site({ "@get-spaka/email": { json: { spaka: POSTMARK }, files: { "AGENT.md": "Use send()." } } });
  const plugin = installedPlugin(root, "@get-spaka/email")!;
  expect(plugin.settings).toEqual(POSTMARK.settings);
  expect(plugin.setup).toBe("dist/setup.js");
  expect(keptFromServer(root)).toEqual(new Set(["POSTMARK_ACCOUNT_TOKEN"]));
  expect(declaredSecrets(root)).toContainEqual({
    plugin: "@get-spaka/email",
    name: "POSTMARK_ACCOUNT_TOKEN",
    purpose: "Postmark's account token.",
    optional: true,
    server: false,
  });
  const skill = pluginSkill(plugin)!.text;
  expect(skill).toContain("POSTMARK_SERVER_TOKEN (Postmark's server token, to send; optional)");
  expect(skill).not.toContain("POSTMARK_ACCOUNT_TOKEN");
  expect(skill).toContain("Its settings, which the modules read from env too");
  expect(skill).toContain("EMAIL_FROM (The address e-mails come from)");
  const told = pluginAddedText(plugin, {});
  expect(told).not.toContain("POSTMARK_ACCOUNT_TOKEN");
  expect(told).toContain("its page of the website's settings");
  const required: Plugin = { ...plugin, secrets: [{ name: "KEEP", purpose: "Kept.", server: false }] };
  expect(pluginAddedText(required, { KEEP: true })).toContain(
    "Its secret KEEP is given, kept by Spaka for the plugin's setup: modules never read it.",
  );
});
