// The spike's app: says whether Chromium's own sandbox holds, then runs the script SPIKE_RUN names in this process.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow } from "electron";

async function main() {
  console.log("app label:", readFileSync("/proc/self/attr/current", "utf8").replace(/\0/g, "").trim());
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await win.loadURL("chrome://sandbox");
  console.log(
    "chrome://sandbox:",
    await win.webContents.executeJavaScript("document.body.innerText.replace(/\\s+/g, ' ')"),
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
