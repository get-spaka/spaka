// Antigravity's pinned CLI under the confinement: its version, and ACP's first exchange, its home its own folder.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bwrapArgs, openFilter } from "./app/confine.mjs";
import { data, end, filter, here, OURS, project, tmp } from "./setting.mjs";

const pin = JSON.parse(readFileSync(join(here, "../../apps/desktop/src/main/agent/antigravity-cli.json"), "utf8"))
  .platforms[`linux-${process.arch}`];
const archive = Buffer.from(await (await fetch(pin.url)).arrayBuffer());
if (createHash("sha256").update(archive).digest("hex") !== pin.sha256)
  throw new Error("the archive is not the pinned one");
const tools = join(data, "tools", "antigravity");
const agyHome = join(data, "antigravity");
for (const dir of [tools, agyHome]) mkdirSync(dir, { recursive: true });
writeFileSync(join(data, "agy.tar.gz"), archive);
execFileSync("tar", ["-xzf", join(data, "agy.tar.gz"), "-C", tools]);
const program = join(tools, "antigravity");

const start = (args) => {
  const fd = openFilter(filter);
  const child = spawn(
    OURS,
    [...bwrapArgs({ write: [project, agyHome], read: [tools], tmp, cwd: project, fd: 3 }), program, ...args],
    {
      cwd: project,
      env: {
        PATH: process.env.PATH,
        HOME: agyHome,
        AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1",
        AGY_CLI_DISABLE_AUTO_UPDATE: "true",
      },
      stdio: ["pipe", "pipe", "pipe", fd],
    },
  );
  closeSync(fd);
  return child;
};
const gather = (child, until, ms) =>
  new Promise((done) => {
    let out = "";
    const timer = setTimeout(() => finish("timed out"), ms);
    const finish = (how) => {
      clearTimeout(timer);
      child.kill();
      done(`${how}\n${out.slice(0, 2500)}`);
    };
    const add = (d) => {
      out += d;
      if (until && out.includes(until)) finish("answered");
    };
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    child.on("exit", (code, signal) => setTimeout(() => finish(`exit ${code} ${signal}`), 100));
  });

const version = start(["--version"]);
version.stdin.end();
console.log("\n===== agy --version, confined:", await gather(version, undefined, 60_000));
const acp = start(["acp", "--dangerously-skip-permissions"]);
acp.stdin.write(
  `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1, clientCapabilities: {} } })}\n`,
);
console.log("\n===== agy acp, confined, initialize:", await gather(acp, '"id":1', 60_000));
end();
