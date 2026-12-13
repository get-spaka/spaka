// The spike's app: says whether Chromium's own sandbox holds, then runs the script SPIKE_RUN names in this process.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow } from "electron";

async function main() {
  console.log("app label:", readFileSync("/proc/self/attr/current", "utf8").replace(/\0/g, "").trim());
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await win.loadURL("data:text/html,<p>a page</p>");
  // Chromium's layers, read on the page's process: a process space of its own (two numbers), and a filter (Seccomp 2).
  const status = readFileSync(`/proc/${win.webContents.getOSProcessId()}/status`, "utf8");
  console.log(
    "Chromium's page process:",
    status
      .match(/^(NSpid|Seccomp|NoNewPrivs):.*$/gm)
      ?.join(", ")
      .replace(/\t/g, " "),
  );
  await import(pathToFileURL(process.env.SPIKE_RUN).href);
}

// Not awaited at the top: Electron is ready only once this module has run.
app
  .whenReady()
  .then(main)
  .then(
    () => app.exit(0),
    (error) => {
      console.error("failed:", error);
      app.exit(1);
    },
  );
