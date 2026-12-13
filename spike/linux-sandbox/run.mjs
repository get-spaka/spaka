// The probe, unconfined then confined in several ways; Node's IPC as the server modules use it; the cost of a start.
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bwrapArgs, openFilter } from "./app/confine.mjs";
import { APP, bin, end, env, filter, here, home, OURS, probeArgs, project, tmp } from "./setting.mjs";

const run = (file, args, stdio = []) =>
  new Promise((done) => {
    const child = spawn(file, args, { cwd: project, env, stdio: ["ignore", "pipe", "pipe", ...stdio] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", (e) => done({ code: null, out: String(e) }));
    child.on("close", (code) => done({ code, out }));
  });
const confined = async (bwrap, program, options = {}) => {
  const fd = openFilter(filter);
  const places = { write: [project], read: [bin, here], readOnly: [join(project, "node_modules")], tmp, cwd: project };
  const result = await run(bwrap, [...bwrapArgs({ ...places, fd: 4, ...options }), ...program], ["ignore", fd]);
  closeSync(fd);
  return result;
};
const show = (title, { code, out }) => console.log(`\n===== ${title}: exit ${code}\n${out.trim()}`);

const probe = ["/bin/bash", ...probeArgs];
show("unconfined, the control", await run(probe[0], probe.slice(1)));
if (existsSync(OURS)) show("Spaka's bwrap", await confined(OURS, probe));
if (existsSync("/usr/bin/bwrap")) show("the system's bwrap", await confined("/usr/bin/bwrap", probe));
if (existsSync(OURS)) {
  show(
    "Spaka's bwrap, user namespaces left open inside",
    await confined(OURS, ["unshare", "-Ur", "true"], { userns: true }),
  );

  // node_modules a link to the home, then missing: what the agent could leave for the next start.
  const modules = join(project, "node_modules");
  renameSync(modules, `${modules}.kept`);
  symlinkSync(home, modules);
  show("node_modules a link to the home", await confined(OURS, ["/bin/bash", "-c", "cat node_modules/secret.txt"]));
  rmSync(modules);
  show(
    "node_modules missing at the start",
    await confined(OURS, ["/bin/bash", "-c", "mkdir node_modules && echo the confined program made it"]),
  );
  rmSync(modules, { recursive: true, force: true });
  renameSync(`${modules}.kept`, modules);
  mkdirSync(modules, { recursive: true });

  // The server modules' process: Electron as Node, --permission, Node's IPC channel on descriptor 3.
  const host = join(here, "host.mjs");
  writeFileSync(host, 'process.on("message",(m)=>process.send({echo:m},()=>process.exit(0)));process.send("ready");');
  const fd = openFilter(filter);
  const started = Date.now();
  const child = spawn(
    OURS,
    [
      ...bwrapArgs({ write: [], read: [project, here], tmp, cwd: project, fd: 4 }),
      APP,
      "--permission",
      `--allow-fs-read=${here}`,
      host,
    ],
    { cwd: project, env: { ELECTRON_RUN_AS_NODE: "1" }, stdio: ["ignore", "pipe", "pipe", "ipc", fd] },
  );
  closeSync(fd);
  let said = "";
  child.stderr.on("data", (d) => (said += d));
  const result = await new Promise((done) => {
    child.on("message", (m) => (m === "ready" ? child.send("hello") : done(`answered ${JSON.stringify(m)}`)));
    child.on("exit", (code, signal) => setTimeout(() => done(`exit ${code} ${signal} ${said}`), 200));
  });
  console.log(`\n===== a server module's process, IPC: ${result}, ${Date.now() - started} ms`);

  const time = (file, args) => {
    const times = [];
    for (let i = 0; i < 20; i++) {
      const at = process.hrtime.bigint();
      const r = spawnSync(file, args, { cwd: project, env });
      if (r.status) return `failed: ${r.stderr}`;
      times.push(Number(process.hrtime.bigint() - at) / 1e6);
    }
    return `${times.sort((a, b) => a - b)[10].toFixed(1)} ms`;
  };
  const places = { write: [project], read: [bin], tmp, cwd: project };
  console.log(
    `\n===== median start of bash: ${time("/bin/bash", ["-c", ":"])} bare, ${time(OURS, [...bwrapArgs(places), "/bin/bash", "-c", ":"])} confined`,
  );

  // Killed with the shell's parent: nothing of it lives on.
  const orphan = spawn(OURS, [...bwrapArgs(places), "/bin/bash", "-c", "sleep 4242 & sleep 4242"], {
    cwd: project,
    env,
  });
  await new Promise((r) => setTimeout(r, 500));
  orphan.kill("SIGKILL");
  await new Promise((r) => setTimeout(r, 500));
  console.log(
    `\n===== left after a kill: ${spawnSync("pgrep", ["-fc", "sleep 4242"]).stdout.toString().trim()} processes`,
  );

  // The program that started bwrap killed, as when Spaka crashes: does the command outlive it?
  const script = `require("child_process").spawn(${JSON.stringify(OURS)}, ${JSON.stringify([...bwrapArgs(places), "/bin/bash", "-c", "sleep 4343 & sleep 4343"])}, { stdio: "ignore" }); setInterval(() => {}, 1000);`;
  const parent = spawn(APP, ["-e", script], {
    cwd: project,
    env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: "inherit",
  });
  const count = () => spawnSync("pgrep", ["-xfc", "sleep 4343"]).stdout.toString().trim();
  await new Promise((r) => setTimeout(r, 1500));
  const before = count();
  parent.kill("SIGKILL");
  await new Promise((r) => setTimeout(r, 1000));
  console.log(`\n===== its starter killed: ${before} processes before, ${count()} after`);
}
end();
