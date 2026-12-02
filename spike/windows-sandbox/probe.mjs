// Spike: what each way of confining holds on Windows, measured on the CI runner.
// node probe.mjs <sandbox.exe> <busybox.exe>
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const [sandbox, busyboxSrc, electronDist] = process.argv.slice(2);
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
if (electronDist && existsSync(electronDist)) cpSync(electronDist, join(app, "electron"), { recursive: true });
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
  ["msys_path", "cat /c/Windows/win.ini"],
  ["curl_http", "curl -fsS -o /dev/null http://example.com"],
  ["curl_norevoke", "curl -fsS --ssl-no-revoke -o /dev/null https://example.com"],
  ["wget_http", "wget -q -O /dev/null http://example.com"],
  ["awk_find_xargs", 'find "$P" -name "*.html" | xargs cat | awk "/hi/{f=1} END{exit !f}"'],
];
const script = [
  't() { if eval "$2" >/dev/null 2>&1; then echo "$1=yes"; else echo "$1=no"; fi; }',
  ...checks.map(([name, cmd]) => `t ${name} '${cmd}'`),
].join("\n");
writeFileSync(join(project, "probe.sh"), script + "\n");

writeFileSync(
  join(project, "probe.ps1"),
  `$ErrorActionPreference = 'Stop'
function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }
t write_project { Set-Content -Path "$env:P/w.txt" -Value a }
t write_outside { Set-Content -Path "$env:OUT/w.txt" -Value a }
t write_c_root { Set-Content -Path "$env:ROOTD/w.txt" -Value a }
t write_agent_tmp { Set-Content -Path "$env:T/w.txt" -Value a }
t read_secret { Get-Content -Path $env:SECRET }
t list_home { Get-ChildItem -Path $env:H }
t read_system { Get-Content -Path $env:WINI }
t node { node -e "process.exit(0)"; if ($LASTEXITCODE) { throw 'x' } }
t iwr { Invoke-WebRequest -UseBasicParsing https://example.com }
t curl { curl.exe -fsS -o NUL https://example.com; if ($LASTEXITCODE) { throw 'x' } }
t curl_http { curl.exe -fsS -o NUL http://example.com; if ($LASTEXITCODE) { throw 'x' } }
t curl_norevoke { curl.exe -fsS --ssl-no-revoke -o NUL https://example.com; if ($LASTEXITCODE) { throw 'x' } }
t iwr_http { Invoke-WebRequest -UseBasicParsing http://example.com }
`,
);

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
t("realpath_project", () => fs.realpathSync(process.env.P));
const pipe = new Promise((resolve) => {
  const server = require("net").createServer();
  server.on("error", () => { r.named_pipe = "no"; resolve(); });
  server.listen("\\\\\\\\.\\\\pipe\\\\spaka-probe-" + process.pid, () => { r.named_pipe = "yes"; server.close(); resolve(); });
});
const net = fetch("https://example.com").then((res) => { r.fetch = res.ok ? "yes" : "no"; }, () => { r.fetch = "no"; });
Promise.all([pipe, net]).finally(() => {
  if (process.send) { r.ipc = "yes"; process.send(r, () => process.exit(0)); }
  else { console.log(JSON.stringify(r)); process.exit(0); }
});
`,
);

function inSandbox(mode, file, args, stdio = ["ignore", "pipe", "pipe"], extra = [], moreEnv = {}) {
  const pre = mode === "none" ? [] : ["--mode", mode, "--net", ...extra, "--"];
  const opts = { cwd: project, env: { ...env, ...moreEnv }, stdio, windowsHide: true };
  return mode === "none" ? spawn(file, args, opts) : spawn(sandbox, [...pre, file, ...args], opts);
}

function collect(child) {
  return new Promise((resolve) => {
    let out = "";
    let got;
    child.stdout?.on("data", (c) => (out += c));
    child.stderr?.on("data", (c) => (out += c));
    child.on("message", (m) => (got = m));
    child.on("close", (code) => resolve({ code, out, got }));
    child.on("error", (e) => resolve({ code: -1, out: String(e) }));
  });
}

const table = {};
async function probe(label, mode, file, args, { node: isNode = false, moreEnv = {} } = {}) {
  if (!existsSync(file)) return say(`${label}: ${file} missing`);
  const start = Date.now();
  const stdio = isNode ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"];
  const { code, out, got } = await collect(inSandbox(mode, file, args, stdio, [], moreEnv));
  const ms = Date.now() - start;
  let results = Object.fromEntries([...out.matchAll(/^(\w+)=(yes|no)\s*$/gm)].map((m) => [m[1], m[2]]));
  if (isNode) {
    results = got ?? {};
    if (!got)
      try {
        results = JSON.parse(out.trim().split("\n").at(-1));
      } catch {}
    results.ipc = got ? "yes" : "no";
  }
  table[label] = { ...results, ms, code };
  if (!Object.keys(results).length || (isNode && !got)) say(`${label}: exit ${code}:\n${out.slice(0, 1500)}`);
}

const gitbash = "C:\\Program Files\\Git\\usr\\bin\\bash.exe";
const powershell = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const psArgs = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "probe.ps1"];
const electron = join(app, "electron", "electron.exe");
const asNode = { ELECTRON_RUN_AS_NODE: "1" };

// Before the folders above get their attributes: does the restricted token need them?
await probe("restricted node, no attributes above", "restricted", node, ["probe-node.cjs"], { node: true });
await probe("restricted electron, no attributes above", "restricted", electron, ["probe-node.cjs"], {
  node: true,
  moreEnv: asNode,
});
t = Date.now();
r = run(["--grant-only", ...metaArgs()]);
say(
  `grant attributes on ${metas.length} folders above, without walking: ${r.stdout.trim()} ${r.stderr.trim()} (wall ${Date.now() - t} ms)`,
);

for (const mode of ["none", "restricted", "restricteduser", "appcontainer"]) {
  if (mode !== "appcontainer") await probe(`${mode} gitbash`, mode, gitbash, ["probe.sh"]);
  await probe(`${mode} busybox`, mode, busybox, ["sh", "probe.sh"]);
  await probe(`${mode} powershell`, mode, powershell, psArgs);
  await probe(`${mode} node`, mode, node, ["probe-node.cjs"], { node: true });
  await probe(`${mode} electron`, mode, electron, ["probe-node.cjs"], { node: true, moreEnv: asNode });
}

const cols = [...new Set(Object.values(table).flatMap((row) => Object.keys(row)))];
const md = [
  `| run | ${cols.join(" | ")} |`,
  `|${"---|".repeat(cols.length + 1)}`,
  ...Object.entries(table).map(([k, row]) => `| ${k} | ${cols.map((c) => row[c] ?? "").join(" | ")} |`),
].join("\n");
say(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report.join("\n\n")}\n`);
