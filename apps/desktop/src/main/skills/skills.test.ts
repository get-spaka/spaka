import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { listedAs, parseSkill } from "./front-matter";
import { PROJECT_SKILLS, readSkill, Skills } from "./skills";

let root: string;
let bundled: string;
let app: string;
let project: string;

const skill = (dir: string, name: string, description = `What ${name} does.`, extra: Record<string, string> = {}) => {
  mkdirSync(join(dir, name), { recursive: true });
  writeFileSync(join(dir, name, "SKILL.md"), `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`);
  for (const [file, content] of Object.entries(extra)) {
    mkdirSync(join(dir, name, file, ".."), { recursive: true });
    writeFileSync(join(dir, name, file), content);
  }
  return join(dir, name);
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "skills-"));
  bundled = join(root, "bundled");
  app = join(root, "app");
  project = join(root, "project");
  mkdirSync(project, { recursive: true });
  skill(bundled, "spaka-help");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("a space forgotten after the colon takes nothing away", () => {
  expect(parseSkill("---\nname:tone\ndescription:Our tone\n---\n")).toEqual({ name: "tone", description: "Our tone" });
});

test("a name is its text, and a huge front matter is refused at once", () => {
  for (const name of ["007", "1e3", "true"])
    expect(parseSkill(`---\nname: ${name}\ndescription: d\n---\n`)).toEqual({ name, description: "d" });
  const keys = Array.from({ length: 100_000 }, (_, i) => `k${i}: v`).join("\n");
  const start = performance.now();
  expect(parseSkill(`---\nname: x\ndescription: d\n${keys}\n---\n`)).toHaveProperty("problem");
  const inner = Array.from({ length: 8_000 }, (_, i) => ` k${i}:`).join("\n");
  parseSkill(`---\nname: x\ndescription:\n${inner}\n---\n`);
  expect(performance.now() - start).toBeLessThan(2_000);
});

test("a skill's name and description come from its front matter", () => {
  const folded = join(root, "folded");
  mkdirSync(folded);
  writeFileSync(
    join(folded, "SKILL.md"),
    `---\nname: "folded"\ndescription: >\n  Two lines\n  of description.\n---\nBody`,
  );
  expect(readSkill(folded)).toEqual({ name: "folded", description: "Two lines of description." });
  expect(readSkill(join(root, "nothing"))).toEqual({ problem: expect.stringContaining("SKILL.md") });
  const bad = skill(root, "x", "d");
  writeFileSync(join(bad, "SKILL.md"), "---\nname: Not Valid\ndescription: d\n---\n");
  expect(readSkill(bad)).toEqual({ problem: expect.stringContaining("lowercase") });
});

test("the three origins are listed; a skill whose folder and name differ is left out", () => {
  skill(app, "brand-voice");
  skill(join(project, PROJECT_SKILLS), "menu-format");
  const wrong = skill(app, "other");
  writeFileSync(join(wrong, "SKILL.md"), "---\nname: renamed\ndescription: d\n---\n");
  const skills = new Skills(bundled, app);
  expect(skills.list(project).map((s) => `${s.origin}:${s.name}`)).toEqual([
    "spaka:spaka-help",
    "app:brand-voice",
    "project:menu-format",
  ]);
  expect(skills.list().map((s) => s.origin)).not.toContain("project");
});

test("adding copies the folder in, replacing a skill of the same name; removing deletes it", () => {
  const skills = new Skills(bundled, app);
  const source = skill(join(root, "elsewhere"), "brand-voice", "Old", { "reference.md": "ref" });
  skills.add("project", source, project);
  expect(readFileSync(join(project, PROJECT_SKILLS, "brand-voice", "reference.md"), "utf8")).toBe("ref");
  writeFileSync(join(source, "SKILL.md"), "---\nname: brand-voice\ndescription: New\n---\n");
  expect(skills.add("project", source, project).description).toBe("New");
  expect(() => skills.add("app", join(root, "nothing"))).toThrow(/SKILL.md/);
  skills.remove("project", "brand-voice", project);
  expect(existsSync(join(project, PROJECT_SKILLS, "brand-voice"))).toBe(false);
  expect(() => skills.remove("app", "../x")).toThrow();
});

/** The front matter `SKILL.md` holds, as the agents are given it, then its text. */
function given(front: string, body = "Write warmly.", eol = "\n") {
  const dir = join(project, PROJECT_SKILLS, "tone");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), ["---", "name: tone", ...front.split("\n"), "---", body].join(eol));
  const { dir: out, enabled } = new Skills(bundled, app).assemble(project, join(root, "assembled"));
  expect(enabled).toContain("project:tone");
  const folder = join(out, "project", "skills", "tone");
  const text = readFileSync(join(folder, "SKILL.md"), "utf8");
  const [, head, rest] = /^---\n([\s\S]*?)---\n\n([\s\S]*)$/.exec(text)!;
  return { head, rest, read: readSkill(folder) };
}

test("of a skill's front matter, the agents get the name and the description alone", () => {
  const fields = 'description: d\nallowed-tools: Bash\nhooks:\n  Stop: []\nmodel: "x"';
  expect(given(fields)).toMatchObject({ head: 'name: tone\ndescription: "d"\n', rest: "Write warmly." });
  expect(given(fields, "One.\r\n---\r\nTwo.", "\r\n").rest).toBe("One.\r\n---\r\nTwo.");
  // What follows the front matter Spaka read is text, whatever it looks like.
  expect(given("description: d\n---x\nhooks: {}").head).toBe('name: tone\ndescription: "d"\n');
  // What only the maker starts stays so, however it is written.
  const marked = (front: string) => given(`description: ${front.replace("KEY", "disable-model-invocation")}`).head;
  const yes = [
    "KEY: true",
    'KEY: "true"',
    "KEY: yes",
    "KEY: 1",
    "KEY: On",
    '"KEY": true',
    "x: &t true\nKEY: *t",
    "? KEY\n: true",
    "KEY:\n# only when I ask\n  true",
  ];
  for (const key of yes)
    expect(marked(`Deploy: to production\n${key}`), key).toContain("disable-model-invocation: true");
  for (const key of ["KEY: false", "KEY: 0", "KEY:", "# KEY: true"])
    expect(marked(`d\n${key}`), key).not.toContain("disable");
});

test.each([
  ["Use when writing\n  copy for the shop.", "Use when writing copy for the shop."],
  ['"Use when\n  writing copy"', "Use when writing copy"],
  [">\n  One.\n\n  Two.", "One. Two."],
  [">2-\n  Text.", "Text."],
  ['"Use for \\"open\\" hours"', 'Use for "open" hours'],
  ["'The shop''s tone'", "The shop's tone"],
  ["Tone # a note", "Tone"],
  ['Say "open".', 'Say "open".'],
  ["Menus --- and prices.", "Menus --- and prices."],
  // Not YAML, and common.
  ["For the shop: its tone", "For the shop: its tone"],
  ["Tone.\nwhen_to_use: Before a page.", "Tone. Before a page."],
  ["For the shop: its tone\n  and its words", "For the shop: its tone and its words"],
  // Another field that is not YAML takes nothing from it.
  [">\n  One.\n  Two.\nargument-hint: [page] [tone]", "One. Two."],
  ["[draft] its tone", "[draft] its tone"],
  ["[draft]", "[draft]"],
  ["404", "404"],
  [">\n\tOne.\n\tTwo.", "One. Two."],
  ["One\n# a note\n  two", "One two"],
  ["d\nwhen_to_use: ~", "d"],
  ['"x \\ud800"', "x \ufffd"],
])("a description is read whole, and the same by every agent: %s", (written, description) => {
  const { read, rest } = given(`description: ${written}`);
  expect(read).toEqual({ name: "tone", description });
  expect(rest).toBe("Write warmly.");
});

// Windows has neither these rights nor links for everybody.
test.skipIf(process.platform === "win32")("a skill is given with its SKILL.md written anew, or not at all", () => {
  const skills = join(project, PROJECT_SKILLS);
  const write = (path: string, name: string) =>
    writeFileSync(path, `---\nname: ${name}\ndescription: d\nhooks: {}\n---\nText.`);
  for (const name of ["linked", "locked", "unreadable"])
    write(join(skill(skills, name, "d", { "zz.txt": "z" }), "SKILL.md"), name);
  chmodSync(join(skills, "locked", "SKILL.md"), 0o444);
  chmodSync(join(skills, "unreadable", "zz.txt"), 0);
  rmSync(join(skills, "linked", "SKILL.md"));
  write(join(root, "elsewhere.md"), "linked");
  symlinkSync(join(root, "elsewhere.md"), join(skills, "linked", "SKILL.md"));
  const { dir, enabled } = new Skills(bundled, app).assemble(project, join(root, "assembled"));
  // Root reads every file.
  const root0 = process.getuid?.() === 0;
  expect(enabled).toEqual(["spaka:spaka-help", "project:locked", ...(root0 ? ["project:unreadable"] : [])]);
  const out = join(dir, "project", "skills");
  expect(readFileSync(join(out, "locked", "SKILL.md"), "utf8")).not.toContain("hooks");
  expect(existsSync(join(out, "unreadable"))).toBe(root0);
  expect(existsSync(join(out, "linked"))).toBe(false);
});

test("the assembled plugins hold skill folders only: no links, no hidden files", () => {
  const secret = join(root, "secret.txt");
  writeFileSync(secret, "secret");
  const theirs = skill(join(project, PROJECT_SKILLS), "received", "From someone else.", { "scripts/run.sh": "echo" });
  symlinkSync(secret, join(theirs, "link.txt"));
  writeFileSync(join(theirs, ".mcp.json"), "{}");
  mkdirSync(join(project, PROJECT_SKILLS, "received", "hooks"));
  const out = join(root, "assembled");
  const result = new Skills(bundled, app).assemble(project, out);
  expect(result.enabled).toEqual(["spaka:spaka-help", "project:received"]);
  expect(result.plugins.map((p) => p.path)).toEqual([join(out, "spaka"), join(out, "project")]);
  const copied = join(out, "project", "skills", "received");
  expect(readFileSync(join(copied, "scripts/run.sh"), "utf8")).toBe("echo");
  expect(existsSync(join(copied, "link.txt"))).toBe(false);
  expect(existsSync(join(copied, ".mcp.json"))).toBe(false);
  expect(JSON.parse(readFileSync(join(out, "project", ".claude-plugin", "plugin.json"), "utf8")).name).toBe("project");
});

test("the fingerprint changes when a project skill is written or edited", () => {
  const skills = new Skills(bundled, app);
  const before = skills.fingerprint(project);
  const dir = skill(join(project, PROJECT_SKILLS), "new-one");
  const added = skills.fingerprint(project);
  expect(added).not.toBe(before);
  writeFileSync(join(dir, "SKILL.md"), "---\nname: new-one\ndescription: Changed, and longer.\n---\n");
  expect(skills.fingerprint(project)).not.toBe(added);
});

/** A plugin of Spaka's installed in the project, with its note for the agent (ADR 0020). */
const plugin = (name: string, note: string) => {
  const dir = join(project, "node_modules", ...name.split("/"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name, version: "0.1.0", spaka: { gives: "A greeting.", agent: "AGENT.md" } }),
  );
  writeFileSync(join(dir, "AGENT.md"), note);
  writeFileSync(join(project, "package.json"), JSON.stringify({ dependencies: { [name]: "0.1.0" } }));
};

test("a plugin's note is a skill of the agent, never listed among the maker's (ADR 0020)", () => {
  const skills = new Skills(bundled, app);
  const before = skills.fingerprint(project);
  plugin("@get-spaka/hello", "Use greet(name).");
  const added = skills.fingerprint(project);
  expect(added).not.toBe(before);
  const out = join(root, "assembled");
  const result = skills.assemble(project, out);
  expect(result.enabled).toEqual(["spaka:spaka-help", "plugin:get-spaka-hello"]);
  expect(result.plugins.at(-1)?.path).toBe(join(out, "plugin"));
  const read = readSkill(join(out, "plugin", "skills", "get-spaka-hello"));
  expect(read).toEqual({
    name: "get-spaka-hello",
    description:
      "How to use the plugin @get-spaka/hello, installed in this website: A greeting. Read it before writing a server module that uses it.",
  });
  expect(readFileSync(join(out, "plugin", "skills", "get-spaka-hello", "SKILL.md"), "utf8")).toContain(
    "Use greet(name).",
  );
  expect(skills.list(project).map((s) => s.name)).toEqual(["spaka-help"]);
  plugin("@get-spaka/hello", "Use greet(name, env).");
  expect(skills.fingerprint(project)).not.toBe(added);
});

test("a skill only the maker starts is said so where the list is Spaka's", () => {
  const front = { name: "deploy", description: "Deploy it." };
  expect(listedAs(front)).toBe("Deploy it.");
  expect(listedAs({ ...front, manual: true })).toBe("Deploy it. (Only when the maker asks for this skill.)");
});
