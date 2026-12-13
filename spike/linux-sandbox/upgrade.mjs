// The running app's right to start bwrap, before and after the package is installed again over it, as apt does for an update.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { BrowserWindow } from "electron";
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
// A page opened from now on: is it still in Chromium's sandbox?
const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, partition: "after" } });
await win.loadURL("data:text/html,<p>after</p>").then(
  () => {
    const status = readFileSync(`/proc/${win.webContents.getOSProcessId()}/status`, "utf8");
    console.log("a page opened after it:", status.match(/^(NSpid|Seccomp):.*$/gm).join(", "));
  },
  (error) => console.log("a page opened after it failed:", String(error)),
);
end();
