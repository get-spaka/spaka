import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, runsDir, SLOW } from "./app.ts";

// A site with Light & dark (ADR 0017, Q563-Q568): its dark block is the
// device's dark mode, a visitor's choice is kept in their browser and applied
// before the page is drawn, Tailwind's dark: follows the mode shown, and the
// preview keeps the mode it shows through a new rendering.
describe("a site with Light & dark", () => {
  let launched: LaunchedApp;
  let server: Server;
  let siteOrigin = "";
  const out = join(runsDir, "modes");
  // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
  const main = <T>(fn: (spaka: any, arg: any, electron: any) => T, arg?: unknown) =>
    launched.app.evaluate(
      (electron, [source, arg]) =>
        new Function("u", "a", "e", `return (${source})(u, a, e)`)(
          (globalThis as { spaka?: unknown }).spaka,
          arg,
          electron,
        ),
      [fn.toString(), arg] as const,
    ) as Promise<Awaited<T>>;
  const invoke = (channel: string, ...args: unknown[]) =>
    launched.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    );
  const until = async (read: () => Promise<unknown>, timeout = 15_000) => {
    timeout *= SLOW;
    const started = Date.now();
    for (;;) {
      const value = await read().catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  const inPreview = (code: string) => main((u, code) => u.preview.view.webContents.executeJavaScript(code), code);
  /** What the page shows: the attributes on <html>, its background, its scheme, and the moon of a dark: class. */
  const READ = `(() => {
    const html = document.documentElement;
    const moon = document.querySelector("[data-check=moon]");
    return {
      mode: html.getAttribute("data-spaka-mode"),
      shown: html.getAttribute("data-spaka-mode-shown"),
      background: getComputedStyle(document.body).backgroundColor,
      scheme: getComputedStyle(html).colorScheme,
      moon: moon ? getComputedStyle(moon).display !== "none" : null,
    };
  })()`;
  /** The exported page, read in a browser view of its own after `steps`, with the device in a mode. */
  const visit = (device: "light" | "dark", steps: string[] = []) =>
    main(
      async (_u, [url, read, device, steps], electron) => {
        const view = new electron.WebContentsView({ webPreferences: { partition: "modes-check" } });
        try {
          // The device's mode for this view alone, kept through its reloads.
          await view.webContents.loadURL("about:blank");
          view.webContents.debugger.attach("1.3");
          await view.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
            features: [{ name: "prefers-color-scheme", value: device }],
          });
          await view.webContents.loadURL(url);
          for (const step of steps) {
            if (step === "reload") {
              await new Promise<void>((r) => {
                view.webContents.once("did-finish-load", () => r());
                view.webContents.reload();
              });
            } else await view.webContents.executeJavaScript(step);
          }
          return await view.webContents.executeJavaScript(read);
        } finally {
          view.webContents.close();
        }
      },
      [`${siteOrigin}/modes/`, READ, device, steps],
    );

  beforeAll(async () => {
    rmSync(out, { recursive: true, force: true });
    server = createServer((req, res) => {
      const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
      let file = join(out, path);
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
      if (!file.startsWith(out) || !existsSync(file)) {
        res.writeHead(404).end("not found");
        return;
      }
      const types: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
      res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
      res.end(readFileSync(file));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    siteOrigin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    launched = await launchApp();
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    await invoke("preview:set-view", "page");
    const path = (await invoke("projects:current")).path as string;
    const theme = readFileSync(join(path, "theme.css"), "utf8")
      .replace(/--theme-color-surface\s*:[^;]+;/, "--theme-color-surface: #fffbeb;")
      .replace(/--theme-color-text\s*:[^;]+;/, "--theme-color-text: #292524;");
    writeFileSync(
      join(path, "theme.css"),
      `${theme}\n:root[data-spaka-mode="dark"] {\n  --theme-color-surface: #1c1410;\n  --theme-color-text: #f5ede4;\n}\n`,
    );
    mkdirSync(join(path, "pages"), { recursive: true });
    writeFileSync(
      join(path, "pages/modes.liquid"),
      `<!doctype html>
<html lang="en">
<head><title>Modes</title></head>
<body class="bg-base-100 text-base-content">
<button type="button" data-spaka-mode-set="toggle" data-check="toggle">
  <span class="hidden dark:inline" data-check="moon">Moon</span>
</button>
<select data-spaka-mode data-check="menu"><option value="light">Light</option><option value="dark">Dark</option><option value="device">Device</option></select>
</body>
</html>
`,
    );
    await until(() => main((u) => u.preview.runtime.routes().some((r: { route: string }) => r.route === "/modes")));
    await invoke("export:run", out, "static");
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    server?.close();
  });

  test("exported, it shows the device's mode when the visitor has chosen none", async () => {
    expect(await visit("light")).toEqual({
      mode: null,
      shown: "light",
      background: "rgb(255, 251, 235)",
      scheme: "light",
      moon: false,
    });
    expect(await visit("dark")).toEqual({
      mode: null,
      shown: "dark",
      background: "rgb(28, 20, 16)",
      scheme: "dark",
      moon: true,
    });
  });

  test("a visitor's choice wins over the device and is kept from one visit to the next", async () => {
    const toggle = `document.querySelector("[data-check=toggle]").click()`;
    // On a dark device, the switch turns the page light; reloaded, it is light from the start.
    const kept = await visit("dark", [toggle, "reload"]);
    expect(kept).toMatchObject({ mode: "light", shown: "light", background: "rgb(255, 251, 235)", moon: false });
    // The menu, on a light device: dark, then the device again, which forgets the choice.
    const menu = (value: string) =>
      `(() => { const s = document.querySelector("[data-check=menu]"); s.value = "${value}"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`;
    expect(await visit("light", [menu("dark"), "reload"])).toMatchObject({ mode: "dark", shown: "dark", moon: true });
    expect(await visit("light", [menu("device"), "reload"])).toMatchObject({ mode: null, shown: "light" });
  });

  test("in the preview, the mode the Theme tab shows stays through a new rendering", async () => {
    await main((u) => u.preview.navigate("/modes"));
    await until(() => inPreview("location.pathname === '/modes' && !!window.__spakaMode"));
    await main((u) => u.preview.showMode("dark"));
    await until(() => inPreview(`document.documentElement.getAttribute("data-spaka-mode-shown") === "dark"`));
    const path = (await invoke("projects:current")).path as string;
    const page = readFileSync(join(path, "pages/modes.liquid"), "utf8");
    writeFileSync(
      join(path, "pages/modes.liquid"),
      page.replace("</body>", '<p data-check="again">Again</p>\n</body>'),
    );
    await until(() => inPreview(`!!document.querySelector("[data-check=again]")`));
    expect(await inPreview(READ)).toMatchObject({ shown: "dark", background: "rgb(28, 20, 16)" });
    await main((u) => u.preview.showMode(null));
    await until(() => inPreview(`document.documentElement.getAttribute("data-spaka-mode") === null`));
  });

  test("the Theme tab of a site with Light & dark: the selector sets one mode's palette, shape and fonts are both (Q566)", async () => {
    const w = launched.window;
    await w.getByTestId("tab-theme").click();
    await w.getByTestId("mode").waitFor();
    // No way back to one mode in the tab: it is asked in the conversation (Q563).
    expect(await w.getByTestId("ask-both").count()).toBe(0);
    expect(await w.getByTestId("modes-back").textContent()).toContain("ask in the conversation");
    expect(await w.getByTestId("mode-light").getAttribute("aria-pressed")).toBe("true");
    // The light mode: Spaka's light palettes, not the dark ones; the preview shows light.
    expect(await w.getByTestId("palette-forest").count()).toBe(1);
    expect(await w.getByTestId("palette-midnight").count()).toBe(0);
    await until(() => inPreview(`document.documentElement.getAttribute("data-spaka-mode-shown") === "light"`));
    expect(await w.getByTestId("both-modes").count()).toBe(1);
    expect(await w.getByTestId("ask-mode").textContent()).toContain("Ask for a light palette");
    await launched.capture("theme-light-and-dark-light");

    await w.getByTestId("mode-dark").click();
    await until(() => inPreview(`document.documentElement.getAttribute("data-spaka-mode-shown") === "dark"`));
    await until(
      async () => (await w.locator('[data-name="--theme-color-surface"] input:not([type])').inputValue()) === "#1c1410",
    );
    expect(await w.getByTestId("palette-midnight").count()).toBe(1);
    expect(await w.getByTestId("palette-forest").count()).toBe(0);
    expect(await w.getByTestId("ask-mode").textContent()).toContain("Ask for a dark palette");
    await launched.capture("theme-light-and-dark-dark");

    // A palette chosen in the dark mode goes to the dark block; the light colors stay.
    await w.getByTestId("palette-midnight").click();
    const path = (await invoke("projects:current")).path as string;
    await until(async () =>
      /:root\[data-spaka-mode="dark"\] \{[^}]*--theme-color-surface: #111827;/.test(
        readFileSync(join(path, "theme.css"), "utf8"),
      ),
    );
    expect((await invoke("theme:get")).values["--theme-color-surface"]).toBe("#fffbeb");
    await until(() => inPreview(`getComputedStyle(document.body).backgroundColor === "rgb(17, 24, 39)"`));

    // Leaving the tab gives the page its own mode back.
    await w.getByTestId("tab-conversation").click();
    await until(() => inPreview(`document.documentElement.getAttribute("data-spaka-mode") === null`));
    await invoke("theme:apply", { "--theme-color-surface": "#1c1410" }, false, "dark");
  });

  test("the Theme tab reads and writes each mode's colors; a site back to one mode shows no mode (Q563, Q566)", async () => {
    const path = (await invoke("projects:current")).path as string;
    const dark = await invoke("theme:get", "dark");
    expect(dark.lightAndDark).toBe(true);
    expect(dark.values["--theme-color-surface"]).toBe("#1c1410");
    expect((await invoke("theme:get")).values["--theme-color-surface"]).toBe("#fffbeb");

    await invoke("theme:apply", { "--theme-color-surface": "#202020", "--theme-radius": "1.5rem" }, false, "dark");
    const written = readFileSync(join(path, "theme.css"), "utf8");
    expect(written).toMatch(/:root\[data-spaka-mode="dark"\] \{[^}]*--theme-color-surface: #202020;/);
    expect((await invoke("theme:get")).values).toMatchObject({
      "--theme-color-surface": "#fffbeb",
      "--theme-radius": "1.5rem",
    });

    // Back to one mode, as the agent does it when asked: the dark block taken out of theme.css.
    writeFileSync(join(path, "theme.css"), written.replace(/:root\[data-spaka-mode="dark"\]\s*\{[^}]*\}\s*/, ""));
    expect(readFileSync(join(path, "theme.css"), "utf8")).not.toContain("data-spaka-mode");
    await until(async () => (await invoke("theme:get")).lightAndDark === false);
    // The page follows: the mode script sets nothing on a site with one mode.
    await until(() => inPreview(`document.documentElement.getAttribute("data-spaka-mode-shown") === null`));
  });
});
