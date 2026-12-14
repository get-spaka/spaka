import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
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

test("of a skill's front matter, the agent gets the name and the description alone", () => {
  const skills = join(project, ".spaka/skills");
  skill(skills, "tone", "d");
  writeFileSync(
    join(skills, "tone", "SKILL.md"),
    '---\r\nname: tone\r\nhooks: {}\r\ndescription: "Warm: a \\"shop\\""\r\nallowed-tools: Bash\r\n---\r\nWrite warmly.\r\n---\r\nmore',
  );
  skill(skills, "unclosed", "d");
  writeFileSync(
    join(skills, "unclosed", "SKILL.md"),
    "---\nname: unclosed\ndescription: d\n---x\nhooks: {}\n---\nText.",
  );
  const { dir } = new Skills(bundled, app).assemble(project, join(root, "assembled"));
  const read = (name: string) => readFileSync(join(dir, "project", "skills", name, "SKILL.md"), "utf8");
  expect(read("tone")).toMatch(/^---\nname: tone\ndescription: ".*"\n---\n\nWrite warmly\.\r\n---\r\nmore$/);
  // What follows the front matter Spaka read is text, whatever it looks like.
  expect(read("unclosed")).toBe('---\nname: unclosed\ndescription: "d"\n---\n\nx\nhooks: {}\n---\nText.');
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
