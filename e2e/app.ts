// Launches the built app for a check, in the background: the agent-app copy
// of Electron (no Dock icon, never activated), background mode on (the window
// is never shown), and a throwaway data folder and projects folder, so that a
// check never touches the maker's own.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright";
import { expect } from "vitest";
import { checkouts } from "../apps/desktop/src/main/dev-keys.ts";
import { backgroundElectron, backgroundPackagedApp } from "../scripts/background-electron.ts";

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

/** How much longer every wait is on CI's runners, much slower than a maker's computer. */
export const SLOW = process.env.CI ? 3 : 1;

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

/**
 * On CI's macOS runners, slower since 2026-12-05, a few checks wait in vain at
 * random (issue #126): they are skipped there until they are made sturdy, and
 * still run everywhere else.
 */
export const FLAKY_ON_MACOS_CI = !!process.env.CI && process.platform === "darwin";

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
  /** Launch the packaged app (apps/desktop/dist) instead of the development build. */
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
  packaged = false,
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
    // An action that waits (a click, a waitFor) gives up in 20 seconds on CI, where a check stuck costs runner time;
    // 30 on a maker's computer, where the checks with a real agent wait for it.
    window.setDefaultTimeout(process.env.CI ? 20_000 : 30_000);
    await window.waitForLoadState("domcontentloaded");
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
      keepPnpm(dataDir);
      // What the app started (a template's packages installing) may still write there a moment: tried again.
      rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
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
  writeFileSync(`${file}.output.log`, app.logs.join(""));
  const log = join(app.dataDir, "logs", "main.log");
  const kept = existsSync(log);
  if (kept) cpSync(log, `${file}.main.log`);
  console.warn(`the app's logs are in ${kept ? `${file}.main.log and ` : ""}${file}.output.log`);
}

/**
 * Spaka's pnpm (ADR 0013) for the whole run, in the run's folder (Q563): each
 * app would otherwise download the program and every package again, into a
 * data folder of its own. The program a first app downloaded is copied into
 * the next apps' data folders (a copy: some checks put a fake pnpm there), and
 * pnpm's store and cache are the run's, which pnpm lets several installs use
 * at once. Outside a run's folder, each app keeps its own.
 */
const sharedPnpm = process.env.SPAKA_TESTS_TMP ? join(process.env.SPAKA_TESTS_TMP, "spaka-pnpm") : undefined;
/** A program smaller than this is a check's fake pnpm, a script, and not kept for the others. */
const REAL_PNPM = 1024 * 1024;

function sharePnpm(dataDir: string) {
  if (!sharedPnpm) return;
  const tools = join(sharedPnpm, "tools");
  if (existsSync(tools)) cpSync(tools, join(dataDir, "tools"), { recursive: true });
  mkdirSync(join(dataDir, "pnpm"), { recursive: true });
  for (const name of ["store", "cache"]) {
    mkdirSync(join(sharedPnpm, name), { recursive: true });
    // A junction on Windows, which needs no rights a symbolic link would.
    symlinkSync(join(sharedPnpm, name), join(dataDir, "pnpm", name), "junction");
  }
}

/** The program this app downloaded, kept for the run's next apps, moved into place whole. */
function keepPnpm(dataDir: string) {
  const tools = join(dataDir, "tools");
  if (!sharedPnpm || !existsSync(tools)) return;
  for (const name of readdirSync(tools)) {
    const kept = join(sharedPnpm, "tools", name);
    const program = readdirSync(join(tools, name)).find((file) => /^pnpm(\.exe)?$/.test(file));
    if (!name.startsWith("pnpm-") || existsSync(kept) || !program) continue;
    if (statSync(join(tools, name, program)).size < REAL_PNPM) continue;
    const partial = `${kept}.partial-${process.pid}`;
    cpSync(join(tools, name), partial, { recursive: true });
    try {
      renameSync(partial, kept);
    } catch {
      rmSync(partial, { recursive: true, force: true });
    }
  }
}

/** The interface's page: Playwright also lists the preview's view as a window. */
async function interfacePage(app: ElectronApplication): Promise<Page> {
  const started = Date.now();
  for (;;) {
    const found = app.windows().find((page) => /renderer\/index\.html|^http:\/\/localhost/.test(page.url()));
    if (found) return found;
    if (Date.now() - started > 20_000)
      throw new Error(`no interface window among: ${app.windows().map((p) => p.url())}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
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
