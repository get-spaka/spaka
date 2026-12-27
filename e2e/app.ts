// Launches the built app for a check, in the background: the agent-app copy
// of Electron (no Dock icon, never activated), background mode on (the window
// is never shown), and a throwaway data folder and projects folder, so that a
// check never touches the maker's own.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright";
import { expect } from "vitest";
import { checkouts } from "../apps/desktop/src/main/dev-keys.ts";
import { pnpmFolders } from "../apps/desktop/src/main/packages/pnpm.ts";
import { PATIENCE, slow, until } from "../apps/desktop/src/main/test-wait.ts";
import { UNDO_FOR } from "../apps/desktop/src/shared/undo.ts";
import { backgroundElectron, backgroundPackagedApp } from "../scripts/background-electron.ts";
import { withoutSecrets } from "./kept-logs.ts";
import { SHARED } from "./shared-packages.ts";

const appDir = join(import.meta.dirname, "../apps/desktop");
export const runsDir = join(import.meta.dirname, ".runs");

/**
 * The Claude sign-in the checks with the real agent use, .cache/agent-config:
 * this checkout's, else its main checkout's when this one is a git worktree,
 * by its own path, since the binary finds its sign-in by that path.
 */
export function agentConfigDir(): string {
  const roots = checkouts(import.meta.dirname);
  const found = roots.map((root) => join(root, ".cache/agent-config")).find((dir) => existsSync(dir));
  return found ?? join(import.meta.dirname, "../.cache/agent-config");
}

/**
 * How much longer a whole check may take on CI's runners, much slower than a maker's computer. A wait within a
 * check has its limit from test-wait.ts (Q818).
 */
export const SLOW = process.env.CI ? 4 : 1;

/**
 * Whether the checks' window is shown, without the focus: on Windows a window
 * never shown draws nothing, and on Linux it gives no picture (a screenshot,
 * the preview's capture for the agent, waits for ever), so on CI's runners
 * there, where nobody works (Linux's screen is xvfb's), it is. Everywhere else
 * a background run stays unseen.
 */
export const SHOWN = !!process.env.CI && (process.platform === "win32" || process.platform === "linux");

/** The same on Windows alone, for what goes wrong only with the window shown there. */
export const SHOWN_ON_WINDOWS = SHOWN && process.platform === "win32";

/** Whether the app shows macOS's shortcuts (⌘) or the others' (Ctrl). */
export const MAC = process.platform === "darwin";

/**
 * Linux, where CI checks each pull request though Spaka is published for
 * macOS and Windows alone: a check of what only those two have (Antigravity,
 * until docs/plans/linux.md's slice 2) is skipped there, saying why.
 */
export const LINUX = process.platform === "linux";

export type LaunchedApp = {
  app: ElectronApplication;
  window: Page;
  dataDir: string;
  projectsDir: string;
  logs: string[];
  /** Saves a picture of the interface into e2e/.runs and returns its path. */
  capture(name: string): Promise<string>;
  close(): Promise<void>;
};

export type LaunchOptions = {
  env?: Record<string, string>;
  /**
   * Launch the packaged app (apps/desktop/dist; on Linux, the one its .deb installed) instead of the development
   * build. SPAKA_PACKAGED=1 does it for every check.
   */
  packaged?: boolean;
  /**
   * The interface follows the appearance setting (Q330) rather than Playwright's
   * light prefers-color-scheme, which the other checks keep so that their pictures
   * do not depend on macOS's appearance.
   */
  followAppearance?: boolean;
  /**
   * The tour opens by itself, as for a new maker (Q328); the other checks start
   * with it seen, so that it covers nothing they look at.
   */
  tour?: boolean;
  /**
   * The welcome screen shows, as for a new maker with no account (Q771); the other
   * checks start with it passed, so that it covers nothing they look at.
   */
  welcome?: boolean;
};

export async function launchApp({
  env = {},
  packaged = process.env.SPAKA_PACKAGED === "1",
  followAppearance = false,
  tour = false,
  welcome = false,
}: LaunchOptions = {}): Promise<LaunchedApp> {
  const scratch = mkdtempSync(join(tmpdir(), "spaka-e2e-"));
  const dataDir = join(scratch, "data");
  const projectsDir = join(scratch, "projects");
  mkdirSync(projectsDir, { recursive: true });
  const seen = { ...(tour ? {} : { tourSeen: true }), ...(welcome ? {} : { welcomeSeen: true }) };
  if (Object.keys(seen).length) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(dataDir, "settings.json"), JSON.stringify(seen));
  }
  sharePnpm(dataDir);
  const app = await _electron.launch({
    executablePath: packaged ? backgroundPackagedApp() : backgroundElectron(),
    args: packaged ? [] : [appDir],
    // Playwright takes Chromium's sandbox off on Linux: the packaged app is checked with it, as a maker has it.
    ...(packaged ? { chromiumSandbox: true } : {}),
    ...(followAppearance ? { colorScheme: null } : {}),
    env: {
      ...cleanEnv(),
      SPAKA_BACKGROUND: "1",
      ...(SHOWN ? { SPAKA_SHOW_INACTIVE: "1" } : {}),
      SPAKA_DATA_DIR: dataDir,
      SPAKA_PROJECTS_DIR: projectsDir,
      // The agent is played back from a recording unless a check asks for the real one ("").
      SPAKA_AGENT_REPLAY: join(import.meta.dirname, "fixtures/bakery.jsonl"),
      // A packaged app sends its statistics to Aptabase: a check's go to a log instead.
      SPAKA_STATS_LOG: join(scratch, "stats.jsonl"),
      // Spaka's hosting is never the real one in a check: a port that answers nothing, or a check's fake.
      SPAKA_HOSTING_API: "http://127.0.0.1:9",
      // The OpenAI and Gemini keys are not checked with the providers (Q776): a check that wants it gives its fake.
      SPAKA_ACCOUNT_CHECKS: "off",
      ...env,
    },
  });
  const logs: string[] = [];
  app.process().stdout?.on("data", (d) => logs.push(String(d)));
  app.process().stderr?.on("data", (d) => logs.push(String(d)));
  // A check may give the app a data folder of its own.
  const kept: Kept = { dataDir: env.SPAKA_DATA_DIR ?? dataDir, logs };
  open.add(kept);
  let window: Page;
  try {
    window = await interfacePage(app);
    // An action that waits (a click, a waitFor) gives up what is stuck, never what is slow (Q818): a minute on CI,
    // where a runner can stop for that long; 30 seconds on a maker's computer.
    window.setDefaultTimeout(process.env.CI ? PATIENCE : 30_000);
    await window.waitForLoadState("domcontentloaded");
    await app.evaluate(tellNavigations).catch(() => {});
    // A note with its Undo goes by itself: it stays a minute on CI, where a runner may stop for longer than it stays.
    await window.evaluate(
      ([note, longer]) => {
        const plain = globalThis.setTimeout.bind(globalThis);
        globalThis.setTimeout = ((run: TimerHandler, wait?: number, ...args: unknown[]) =>
          plain(run, wait === note ? longer : wait, ...args)) as typeof globalThis.setTimeout;
      },
      [UNDO_FOR, slow(UNDO_FOR)] as const,
    );
  } catch (error) {
    // An app that never showed its window: its logs kept, and it is closed.
    keep(kept, `${checkName()}-launch`);
    open.delete(kept);
    await app.close().catch(() => {});
    throw error;
  }
  return {
    app,
    window,
    dataDir,
    projectsDir,
    logs,
    async capture(name) {
      mkdirSync(runsDir, { recursive: true });
      const file = join(runsDir, `${name}.png`);
      // A picture is for people to look at: one that does not come in 10 seconds is not taken.
      const png = await window.screenshot({ timeout: 10_000 }).catch(() => undefined);
      if (png) writeFileSync(file, png);
      else console.warn(`no picture ${name}: the window did not give one in 10 seconds`);
      return file;
    },
    async close() {
      // Closed by a check that failed (in the check, or after it): its logs are kept first.
      if (current?.failed()) keep(kept, current.name);
      open.delete(kept);
      await app.close();
      // What the app started (a template's packages installing) may still write there a moment: tried again.
      rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}

/**
 * Run in the app: what its preview loads, and what cuts it short, told in its output with the time. A check that
 * waits for a page that never comes is explained by them (Q818).
 */
function tellNavigations() {
  // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
  const contents = (globalThis as any).spaka?.preview?.view.webContents as Electron.WebContents | undefined;
  if (!contents) return;
  const tell = (what: string) => console.log(`[preview ${new Date().toISOString().slice(11, 23)}] ${what}`);
  contents.on("did-start-navigation", (d) => d.isMainFrame && !d.isSameDocument && tell(`goes to ${d.url}`));
  contents.on("did-navigate", (_event, url) => tell(`is at ${url}`));
  contents.on("did-stop-loading", () => tell("has stopped loading"));
  contents.on("did-fail-load", (_event, code, text, url, main) => main && tell(`failed: ${url} ${code} ${text}`));
  contents.on("unresponsive", () => tell("does not respond"));
  contents.on("render-process-gone", (_event, d) => tell(`its process is gone: ${d.reason}`));
}

type Kept = { dataDir: string; logs: string[]; keptAs?: string };

/** The apps launched and not closed yet, whose logs a failed check keeps. */
const open = new Set<Kept>();

/** The check under way (e2e/keep-logs.ts): its name, and whether it failed. */
let current: { name: string; failed(): boolean } | undefined;

export function checkStarted(check: typeof current) {
  current = check;
}

/** The check's name, or its file's while none runs (a beforeAll). */
function checkName(): string {
  return current?.name ?? (expect.getState().testPath ?? "check").replace(/^.*[\\/]/, "").replace(/\.e2e\.ts$/, "");
}

/**
 * Keeps, for a check that failed, the logs of the apps still open (Q778) in
 * e2e/.runs/: the app's own log (logs/main.log in its data folder), and what
 * it printed. Its last lines say what it was doing when it stopped answering.
 */
export function keepLogs(name: string) {
  let n = 0;
  for (const app of open) keep(app, open.size > 1 ? `${name}-${++n}` : name);
}

function keep(app: Kept, name: string) {
  // Once per check: an app closed after its check failed was kept when it failed.
  if (app.keptAs === name || app.keptAs?.startsWith(`${name}-`)) return;
  app.keptAs = name;
  const file = join(runsDir, name);
  mkdirSync(runsDir, { recursive: true });
  writeFileSync(`${file}.output.log`, withoutSecrets(app.logs.join("")));
  const log = join(app.dataDir, "logs", "main.log");
  const kept = existsSync(log);
  if (kept) writeFileSync(`${file}.main.log`, withoutSecrets(readFileSync(log, "utf8")));
  console.warn(`the app's logs are in ${kept ? `${file}.main.log and ` : ""}${file}.output.log`);
}

/**
 * Spaka's pnpm (ADR 0013), its store and its cache, fetched before the first check (shared-packages.ts, Q818):
 * each app would otherwise download the program and every package again, into a data folder of its own. The
 * program is copied (some checks put a fake pnpm there); the store and the cache are shared, which pnpm lets
 * several installs do at once.
 */
function sharePnpm(dataDir: string) {
  const { program, store, cache } = pnpmFolders(SHARED);
  const own = pnpmFolders(dataDir);
  if (existsSync(program)) {
    mkdirSync(dirname(own.program), { recursive: true });
    cpSync(program, own.program);
  }
  mkdirSync(dirname(own.store), { recursive: true });
  for (const [shared, place] of [
    [store, own.store],
    [cache, own.cache],
  ] as const) {
    mkdirSync(shared, { recursive: true });
    // A junction on Windows, which needs no rights a symbolic link would.
    symlinkSync(shared, place, "junction");
  }
}

/** The interface's page: Playwright also lists the preview's view as a window. */
function interfacePage(app: ElectronApplication): Promise<Page> {
  return until(
    () => app.windows().find((page) => /renderer\/index\.html|^http:\/\/localhost/.test(page.url())),
    20_000,
    { hint: () => `the windows are: ${app.windows().map((p) => p.url())}` },
  );
}

/** Opens the settings panel over the window (Q123) from the sidebar's button. */
export async function openSettings(window: Page): Promise<Page> {
  await window.getByTestId("open-settings").click();
  await window.getByTestId("settings").waitFor();
  return window;
}

function cleanEnv() {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith("ELECTRON_") && !key.startsWith("VITEST")) env[key] = value;
  }
  return env;
}

/** The apps macOS knows by the name Electron: their process and how it classes them. */
function electronApps(): { pid: string; type: string }[] {
  const list = execFileSync("lsappinfo", ["list"], { encoding: "utf8" });
  return list
    .split(/^\s*\d+\) /m)
    .filter((block) => block.startsWith('"Electron"'))
    .flatMap((block) => {
      const m = /pid = (\d+) [^\n]*type="(\w+)"/.exec(block);
      return m ? [{ pid: m[1]!, type: m[2]! }] : [];
    });
}

/**
 * Watches, on macOS, which app is in front while a check runs, and how macOS
 * classes the app under test: an Electron app started after the watch, not
 * one already running (the development run, `pnpm dev:live`).
 * `stop()` returns every distinct observation.
 */
export function watchFront() {
  const seen = new Set<string>();
  let already: Set<string> | undefined;
  try {
    already = new Set(electronApps().map((a) => a.pid));
  } catch {
    already = new Set();
  }
  const read = () => {
    try {
      const front = execFileSync("lsappinfo", ["front"], { encoding: "utf8" }).trim();
      const name = execFileSync("lsappinfo", ["info", "-only", "name", front], { encoding: "utf8" });
      const match = /"(?:LSDisplayName|name)"="([^"]*)"/.exec(name) ?? /^"([^"]*)"/m.exec(name);
      seen.add(`front:${match?.[1] ?? name.trim()}`);
      for (const app of electronApps()) if (!already?.has(app.pid)) seen.add(`electron:${app.type}`);
    } catch {
      // lsappinfo can fail for an instant while apps start or quit.
    }
  };
  // lsappinfo is macOS's own: elsewhere nothing is watched.
  if (process.platform !== "darwin") return { stop: () => [...seen] };
  read();
  const timer = setInterval(read, 50);
  return {
    stop() {
      clearInterval(timer);
      read();
      return [...seen];
    },
  };
}
