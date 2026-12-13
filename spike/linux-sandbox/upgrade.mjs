// The running app's right to start bwrap, before and after the package is installed again over it, as apt does for an update.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { end, OURS } from "./setting.mjs";

const label = () => readFileSync("/proc/self/attr/current", "utf8").replace(/\0/g, "").trim();
const start = () => {
  const r = spawnSync(OURS, ["--ro-bind", "/", "/", "--unshare-user", "--unshare-pid", "true"]);
  return r.status === 0 ? "started" : `refused: ${r.stderr}`.trim();
};
console.log(`\n===== before the update: ${label()}, ${start()}`);
const dpkg = spawnSync("sudo", ["dpkg", "-i", process.env.SPIKE_DEB]);
console.log(`dpkg: exit ${dpkg.status}`, dpkg.status ? String(dpkg.stderr) : "");
console.log(`===== after the update, same app: ${label()}, ${start()}`);
end();
