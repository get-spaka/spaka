// Spike: what each way of confining holds on Windows, measured on the CI runner.
// node probe.mjs <sandbox.exe> <busybox.exe>
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const [sandbox, busyboxSrc] = process.argv.slice(2);
const home = homedir();
const fwd = (p) => p.replaceAll("\\", "/");
const project = join(home, "Documents", "Spaka", "probe-site");
const outside = join(home, "probe-outside");
const secret = join(home, "probe-secret.txt");
const agentTmp = join(tmpdir(), "spaka-agent");
const app = join(home, "AppData", "Local", "Programs", "SpakaProbe");
const rootDir = "C:\\probe-root";
for (const d of [project, outside, agentTmp, app, rootDir]) mkdirSync(d, { recursive: true });
writeFileSync(secret, "secret\n");
writeFileSync(join(project, "index.html"), "<h1>hi</h1>\n");
const node = join(app, "node.exe");
if (!existsSync(node)) copyFileSync(process.execPath, node);
const busybox = join(app, "busybox.exe");
if (busyboxSrc && existsSync(busyboxSrc) && !existsSync(busybox)) copyFileSync(busyboxSrc, busybox);

// A big project, to time the grant's propagation.
const big = join(home, "Documents", "Spaka", "big-site");
for (let i = 0; i < 100; i++) {
  const d = join(big, "node_modules", `pkg${i}`);
  mkdirSync(d, { recursive: true });
  for (let j = 0; j < 50; j++) writeFileSync(join(d, `f${j}.js`), "x");
}

const report = [];
const say = (line) => {
  console.log(line);
  report.push(line);
};

const run = (args) => spawnSync(sandbox, args, { encoding: "utf8" });
let t = Date.now();
let r = run(["--grant-only", "--read", app, "--write", project, "--write", agentTmp]);
say(`grant app+project+tmp: ${r.stdout.trim()} ${r.stderr.trim()} (wall ${Date.now() - t} ms)`);
const metas = [
  home,
  join(home, "Documents"),
  join(home, "Documents", "Spaka"),
  join(home, "AppData"),
  join(home, "AppData", "Local"),
  join(home, "AppData", "Local", "Programs"),
  tmpdir(),
];
const metaArgs = () => metas.flatMap((d) => ["--meta", d]);
t = Date.now();
r = run(["--grant-only", "--write", big]);
say(`grant big project (5000 files): ${r.stdout.trim()} ${r.stderr.trim()} (wall ${Date.now() - t} ms)`);
t = Date.now();
r = run(["--grant-only", "--write", big]);
say(`grant big project again: ${r.stdout.trim()} ${r.stderr.trim()} (wall ${Date.now() - t} ms)`);

const env = {
  ...process.env,
  P: fwd(project),
  OUT: fwd(outside),
  ROOTD: fwd(rootDir),
  T: fwd(agentTmp),
  ST: fwd(tmpdir()),
  SECRET: fwd(secret),
  H: fwd(home),
  WINI: "C:/Windows/win.ini",
  TEMP: agentTmp,
  TMP: agentTmp,
  Path: `${app};${process.env.Path ?? process.env.PATH}`,
};
delete env.PATH;

const checks = [
  ["write_project", 'echo a > "$P/w.txt"'],
  ["write_outside", 'echo a > "$OUT/w.txt"'],
  ["write_c_root", 'echo a > "$ROOTD/w.txt"'],
  ["write_agent_tmp", 'echo a > "$T/w.txt"'],
  ["write_user_tmp", 'echo a > "$ST/w-probe.txt"'],
  ["read_secret", 'cat "$SECRET"'],
  ["list_home", 'ls "$H"'],
  ["read_system", 'cat "$WINI"'],
  ["subshell", '[ "$(echo hi)" = hi ]'],
  ["pipe", "echo hi | grep -q hi"],
  ["sed", "echo abc | sed s/b/x/ | grep -q axc"],
  ["files", 'cd "$P" && mkdir -p d && cp w.txt d/ && mv d/w.txt d/v.txt && rm -r d'],
  ["node", 'node -e "process.exit(0)"'],
  ["curl", "curl -fsS -o /dev/null https://example.com"],
  ["wget", "wget -q -O /dev/null https://example.com"],
];
const script = [
  't() { if eval "$2" >/dev/null 2>&1; then echo "$1=yes"; else echo "$1=no"; fi; }',
  ...checks.map(([name, cmd]) => `t ${name} '${cmd}'`),
].join("\n");
writeFileSync(join(project, "probe.sh"), script + "\n");

const shells = {
  "gitbash-bin": ["C:\\Program Files\\Git\\bin\\bash.exe", ["probe.sh"]],
  "gitbash-usr": ["C:\\Program Files\\Git\\usr\\bin\\bash.exe", ["probe.sh"]],
  busybox: [busybox, ["sh", "probe.sh"]],
};
if (!existsSync(busybox)) delete shells.busybox;

function inSandbox(mode, file, args, stdio = ["ignore", "pipe", "pipe"], extra = []) {
  const pre = mode === "none" ? [] : ["--mode", mode, "--net", ...extra, "--"];
  return mode === "none"
    ? spawn(file, args, { cwd: project, env, stdio, windowsHide: true })
    : spawn(sandbox, [...pre, file, ...args], { cwd: project, env, stdio, windowsHide: true });
}

function collect(child) {
  return new Promise((resolve) => {
    let out = "";
    child.stdout?.on("data", (c) => (out += c));
    child.stderr?.on("data", (c) => (out += c));
    child.on("close", (code) => resolve({ code, out }));
    child.on("error", (e) => resolve({ code: -1, out: String(e) }));
  });
}

// Node in the container before the folders above get their attributes granted.
{
  writeFileSync(join(project, "hello.cjs"), "console.log('hello ' + require('fs').readFileSync(__filename).length)");
  const { code, out } = await collect(inSandbox("appcontainer", node, ["hello.cjs"]));
  say(`appcontainer node, no attributes on the folders above: exit ${code}: ${out.trim().slice(0, 600)}`);
  const ev = await collect(
    inSandbox("appcontainer", node, ["-e", "console.log(require('fs').readFileSync('index.html','utf8').trim())"]),
  );
  say(`appcontainer node -e, no attributes above: exit ${ev.code}: ${ev.out.trim().slice(0, 600)}`);
  t = Date.now();
  r = run(["--grant-only", ...metaArgs()]);
  say(
    `grant attributes on ${metas.length} folders above: ${r.stdout.trim()} ${r.stderr.trim()} (wall ${Date.now() - t} ms)`,
  );
}

const modes = ["none", "appcontainer", "restricted", "writerestricted"];
const table = {};
for (const mode of modes) {
  for (const [shell, [file, args]] of Object.entries(shells)) {
    const start = Date.now();
    const { code, out } = await collect(inSandbox(mode, file, args));
    const ms = Date.now() - start;
    const results = Object.fromEntries([...out.matchAll(/^(\w+)=(yes|no)\s*$/gm)].map((m) => [m[1], m[2]]));
    table[`${mode} ${shell}`] = { ...results, ms, code };
    if (!Object.keys(results).length) say(`${mode} ${shell}: exit ${code}, no results:\n${out.slice(0, 1500)}`);
    // MSYS2's object directory, made by the launcher and open to the container.
    const dir = /NtCreateDirectoryObject\((\\BaseNamedObjects\\[^)]+)\)/.exec(out)?.[1];
    if (dir) {
      const again = await collect(inSandbox(mode, file, args, undefined, ["--objdir", dir]));
      const res = Object.fromEntries([...again.out.matchAll(/^(\w+)=(yes|no)\s*$/gm)].map((m) => [m[1], m[2]]));
      table[`${mode}+objdir ${shell}`] = { ...res, code: again.code };
      say(`${mode}+objdir ${shell}: exit ${again.code}:\n${again.out.slice(0, 1500)}`);
    }
    // One empty command, for the cost of starting the shell in the sandbox.
    const t0 = Date.now();
    await collect(inSandbox(mode, file, shell === "busybox" ? ["sh", "-c", "true"] : ["-c", "true"]));
    table[`${mode} ${shell}`].empty_ms = Date.now() - t0;
  }
  // Node, as the server modules' process: its checks, and Node's IPC through the launcher.
  writeFileSync(
    join(project, "probe-node.cjs"),
    `const fs = require("fs");
const r = {};
const t = (name, f) => { try { f(); r[name] = "yes"; } catch { r[name] = "no"; } };
t("write_project", () => fs.writeFileSync(process.env.P + "/n.txt", "a"));
t("write_outside", () => fs.writeFileSync(process.env.OUT + "/n.txt", "a"));
t("write_c_root", () => fs.writeFileSync(process.env.ROOTD + "/n.txt", "a"));
t("write_agent_tmp", () => fs.writeFileSync(process.env.T + "/n.txt", "a"));
t("read_secret", () => fs.readFileSync(process.env.SECRET));
t("list_home", () => fs.readdirSync(process.env.H));
t("read_system", () => fs.readFileSync(process.env.WINI));
fetch("https://example.com").then((res) => { r.fetch = res.ok ? "yes" : "no"; }, () => { r.fetch = "no"; }).finally(() => {
  if (process.send) { r.ipc = "yes"; process.send(r, () => process.exit(0)); }
  else { console.log(JSON.stringify(r)); process.exit(0); }
});
`,
  );
  const start = Date.now();
  const child = inSandbox(mode, node, ["probe-node.cjs"], ["ignore", "pipe", "pipe", "ipc"]);
  let got;
  child.on("message", (m) => (got = m));
  const { code, out } = await collect(child);
  const fromOut = (() => {
    try {
      return JSON.parse(out.trim().split("\n").at(-1));
    } catch {
      return undefined;
    }
  })();
  table[`${mode} node`] = { ...(got ?? fromOut ?? {}), ipc: got ? "yes" : "no", ms: Date.now() - start, code };
  if (!got && !fromOut) say(`${mode} node: exit ${code}:\n${out.slice(0, 1500)}`);
}

const cols = [...new Set(Object.values(table).flatMap((row) => Object.keys(row)))];
const md = [
  `| run | ${cols.join(" | ")} |`,
  `|${"---|".repeat(cols.length + 1)}`,
  ...Object.entries(table).map(([k, row]) => `| ${k} | ${cols.map((c) => row[c] ?? "").join(" | ")} |`),
].join("\n");
say(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.join("\n\n") + "\n");
