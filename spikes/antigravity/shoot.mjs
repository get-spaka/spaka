// node shoot.mjs <url> <outPrefix> — a full page on a computer and on a phone.
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/apps/desktop/package.json");
const { chromium } = require("playwright");
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch();
for (const [name, viewport, scale] of [
  ["desktop", { width: 1440, height: 900 }, 1],
  ["phone", { width: 390, height: 844 }, 2],
]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  await page.goto(url, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}-${name}.png`, fullPage: true });
}
await browser.close();
