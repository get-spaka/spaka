// Entry point of the app's main process.
import {
  existsSync,
  type FSWatcher,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  watch,
  writeFileSync,
} from "node:fs";
import { homedir, hostname } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { type BuildIO, normalBasePath, slug as siteSlug } from "@spaka/builder";
import {
  Datasources,
  type Kit,
  lightnessOf,
  mediaInfo,
  readRecordFile,
  recordFile,
  recordOf,
  recordTitle,
  STATUS_COLORS,
  siteAssets,
  TEST_RECORDS_DIR,
  titleField,
  titleOf,
  withDefaults,
} from "@spaka/runtime";
import { diskSource, setClock } from "@spaka/runtime/node";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  screen as displays,
  Menu,
  Notification,
  nativeTheme,
  net,
  safeStorage,
  shell,
} from "electron";
import electronUpdater from "electron-updater";
import { isPlan } from "../shared/conversation";
import { type ImageAccount, imageModelFor, imageModelForRequest } from "../shared/image-models";
import {
  accountOf,
  type ConnectorInfo,
  type ContentDatasource,
  type ContentRecord,
  type ContentRecordSummary,
  type ExportLink,
  type GitHubPublishStep,
  type GitHubSite,
  type GitSyncRequest,
  type GitSyncState,
  type HistoryEntry,
  KEY_ACCOUNTS,
  type MediaFound,
  type MediaItem,
  type PageComment,
  type PreviewBarChoice,
  type PreviewView,
  type ProjectInfo,
  type Rect,
  type SandboxFailure,
  type SandboxState,
  SETTINGS_PAGES,
  type SettingsPage,
  type SpakaPublishStep,
  TEXT_SIZES,
} from "../shared/ipc";
import { acceleratorOf, type Command } from "../shared/shortcuts";
import { en as t } from "../shared/strings/en";
import { AgyAccount, besideHome } from "./agent/acp/account";
import { Agent, projectNameFrom } from "./agent/agent";
import { agyProgram, ensureAgy } from "./agent/antigravity-cli";
import { AgentAuth } from "./agent/auth";
import { claudeModelName, claudeReplacement } from "./agent/claude-models";
import { agentBinary, appBundle, cleanEnv, nodeLauncher, withPathFirst } from "./agent/confinement";
import { instructionsFor } from "./agent/instructions";
import {
  claudeShell,
  freshFolder,
  linuxConfine,
  linuxSandbox,
  placesToHide,
  SandboxRefused,
  sandboxCause,
} from "./agent/linux-sandbox";
import { namingModelFor, namingOffered } from "./agent/naming";
import { PiAccounts } from "./agent/pi/accounts";
import { VaultSignIns } from "./agent/pi/connectors";
import { PiRecorder, piReplay } from "./agent/pi/replay";
import { GCLOUD_SIGN_IN } from "./agent/pi/vertex";
import { isGoogleSearch } from "./agent/pi/web-search";
import { claudeExtras, SPAKA_SERVER } from "./agent/preview-tool";
import { NOT_ANSWERED } from "./agent/questions";
import { Recorder, replayed, replayHolds, replayQuery } from "./agent/replay";
import type { AgentKit } from "./agent/runner";
import { TurnChecks } from "./agent/turn-checks";
import {
  type Grants,
  longPath,
  protectProcess,
  standInEnv,
  windowsConfine,
  windowsPowerShell,
  windowsSandbox,
} from "./agent/windows-sandbox";
import { AppSettingsStore, zoomFor } from "./app-settings";
import { Connectors } from "./connectors/connectors";
import { Comments, commentsMessage } from "./editing/comments";
import { NAVIGATION, pageKey } from "./editing/data-drop";
import { Editor } from "./editing/editor";
import { EditRefused } from "./editing/edits";
import { AgentNotes } from "./editing/notes";
import { useBlocks } from "./editing/use-blocks";
import { readEnvironment } from "./environment";
import { described, Gallery, ProjectBlocks } from "./gallery/catalogue";
import { BlockPeek } from "./gallery/peek";
import { BlockIndex, findWithDesign } from "./gallery/search";
import { blockShown } from "./gallery/shown";
import { Thumbnails } from "./gallery/thumbnails";
import { GitSyncError } from "./git-sync/engine";
import { GitSync } from "./git-sync/git-sync";
import { Syncer } from "./git-sync/syncer";
import { History, published as isPublished } from "./history/history";
import {
  GENERATIONS_A_TURN,
  type GeneratedImage,
  generateImage,
  type ImageCredentials,
  splitImageModel,
} from "./images/generate";
import { generateIntoMedia } from "./images/into-media";
import { createIpc } from "./ipc";
import { FileTap } from "./live/tap";
import { errorText, log, openLog } from "./log";
import { addFoundImages, libraryFiles, mediaKind, usesLabel, usesOf, usingFiles } from "./media/library";
import { FixtureImages, type ImageFinder, ImageSearch, imagesAnswer } from "./media/search";
import { buildMenu } from "./menu";
import { fixtureFetch } from "./packages/fixture-fetch";
import { exportWarnings, flawNotices, greyAnswer, greyCard, syncNotices } from "./packages/maker";
import { PackageModules } from "./packages/modules";
import { Packages } from "./packages/packages";
import { pluginPages, siteDomain } from "./packages/plugin-pages";
import { declaredSecrets, pluginAddedText, requiredSecrets } from "./packages/plugins";
import { pnpmFolders } from "./packages/pnpm";
import { ensureRolldown } from "./packages/rolldown";
import { hasPages, putBackSiteField, readSiteField, setKit } from "./packages/site-package";
import { Outbox } from "./preview/outbox";
import { Preview } from "./preview/preview";
import { ServerProcess } from "./preview/server-process";
import { testRecordFile } from "./preview/test-records";
import { isEffort, Projects, readProjectFile } from "./projects";
import { pendingChanges } from "./publish/changes";
import { GitHubAccount } from "./publish/github-account";
import {
  type CsvRecord,
  callSite,
  ManagementTokens,
  publishedRecords,
  recordsCsv,
  SiteUnavailable,
} from "./publish/management";
import { publishChoices, publishProject } from "./publish/publish";
import { folderPlace, folderService } from "./publish/services/folder";
import { githubPlace, githubService, pagesAddress } from "./publish/services/github";
import type { DeployIO, HostingService, Place } from "./publish/services/service";
import { spakaPlace, spakaService } from "./publish/services/spaka";
import { deviceName, SpakaAccount } from "./publish/spaka-account";
import { type PublishState, readPublishState, writePublishState } from "./publish/state";
import { allSealed, type Vault } from "./sealed";
import { SECRET_NAME, SiteSecrets } from "./secrets/site-secrets";
import { Skills } from "./skills/skills";
import { APTABASE_KEY, errorType, type PUBLISH_WAYS, Stats } from "./stats";
import { INSTALLED, LOOK_EVERY_MS, openOnceEnded, systemUpdater } from "./system-updater";
import { adaptMessage, copyTemplate, removalMessage, removalsOf, reviewNote, stepMessage } from "./templates/adapt";
import {
  adaptationGuide,
  adaptationView,
  continueAdaptation,
  finishAdaptation,
  pickNext,
  readAdaptation,
  removeStep,
  turnEnded,
} from "./templates/adaptation";
import { pagePicture, shownPages } from "./templates/large";
import { TEMPLATES_URL, TemplateLibrary } from "./templates/library";
import { pagesAnswered, readPagesCard } from "./templates/pages-card";
import { Fonts } from "./theme/fonts";
import { PaletteLibrary } from "./theme/palette-library";
import { savePalette } from "./theme/save-palette";
import { hasDarkMode, readTheme, type ThemeMode, type ThemeValues, themeColors, writeTheme } from "./theme/theme-file";
import { TipOverlay } from "./tip-overlay";
import { opensTour, type TourMoment } from "./tour";
import { Updates, updatedSince } from "./update";
import { type KeyringVault, linuxVault } from "./vault";

const here = fileURLToPath(new URL(".", import.meta.url));
const env = readEnvironment(process.env, app.getPath("documents"));
/** The conversation's events after which editing by hand may pause or come back (Q91, Q294). */
const PAUSING = new Set(["turn-start", "turn-end", "question", "pages", "question-settled", "plan", "plan-settled"]);
/** Those after which the websites waiting for the maker may have changed (Q292). */
const WAITING = new Set(["turn-end", "question", "pages", "question-settled", "plan", "plan-settled"]);

if (env.dataDir) app.setPath("userData", env.dataDir);

if (env.background) {
  app.dock?.hide();
  // Chromium stops drawing, and slows the timers of, a window that is not
  // displayed. A check in the background needs the app to behave as if it were.
  app.commandLine.appendSwitch("disable-features", "MacWebContentsOcclusion,CalculateNativeWinOcclusion");
  app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
  app.commandLine.appendSwitch("disable-renderer-backgrounding");
  // On Windows a machine without a graphics card (a CI runner) stalls the GPU process at times, and the window stops
  // drawing: a background run draws in software there.
  if (process.platform === "win32") app.disableHardwareAcceleration();
  // On Linux without a graphics card (a CI runner, a container) Chromium gives a page no WebGL unless it may draw it in
  // software, with SwiftShader: a template's WebGL (ogl) would fail to start there.
  if (process.platform === "linux") app.commandLine.appendSwitch("enable-unsafe-swiftshader");
}

// An exception at start-up would otherwise open a modal dialog that waits for
// a click, which a background run never gets.
process.on("uncaughtException", (error) => {
  console.error("[spaka] uncaught exception", error);
  log("app", "uncaught exception", { error: errorText(error), stack: error?.stack?.slice(0, 2000) });
  if (env.background || !app.isReady()) app.exit(1);
});

app.setName("Spaka");

// On Windows, Spaka's sandbox (ADR 0019): its launcher, and Spaka's own process
// closed to the confined programs before it starts any (Q811), and so all it
// starts unconfined, the agents' programs among them: the maker's default access
// list would let them read its memory, the providers' keys and the git tokens in it.
const windowsTools =
  process.platform === "win32"
    ? windowsSandbox(app.isPackaged ? join(process.resourcesPath, "sandbox") : join(here, "../sandbox"))
    : undefined;
// On Linux, Spaka's sandbox (ADR 0025).
const linuxTools =
  process.platform === "linux"
    ? linuxSandbox(app.isPackaged ? join(process.resourcesPath, "sandbox") : join(here, "../sandbox"))
    : undefined;
let unprotected: string | undefined;
if (windowsTools) {
  try {
    protectProcess(windowsTools);
  } catch (error) {
    unprotected = (error as Error).message;
    console.error(`Spaka's sandbox: ${unprotected}`);
  }
}

async function main() {
  if (!env.background && !app.requestSingleInstanceLock()) return app.quit();
  // Windows names the app's notifications by this id (the installer's shortcut carries it too).
  if (process.platform === "win32") app.setAppUserModelId("app.spaka.desktop");
  await app.whenReady();
  // The app's log (Q778), in its data folder: what a check or a maker sends back when something hung.
  openLog(join(app.getPath("userData"), "logs"));
  log("app", "started", { version: app.getVersion(), platform: process.platform, background: !!env.background });
  if (unprotected) log("app", "process not protected", { error: unprotected });
  // A packaged app has its icon in its bundle; a development run shows it in the Dock all the same.
  if (!app.isPackaged && !env.background) app.dock?.setIcon(join(here, "../../build/icon.png"));

  const settings = new AppSettingsStore(join(app.getPath("userData"), "settings.json"));

  // The interface's appearance (Q330): nativeTheme turns it into prefers-color-scheme for
  // the interface, and the window's background follows, so that it never shows the other.
  nativeTheme.themeSource = settings.get().appearance;
  // Anonymous usage statistics (Q331, Q334), unless the maker switched them off.
  const stats = new Stats({
    allowed: () => settings.get().statistics,
    appVersion: app.getVersion(),
    osName: process.platform === "darwin" ? "macOS" : process.platform === "win32" ? "Windows" : "Linux",
    osVersion: process.getSystemVersion(),
    key: APTABASE_KEY,
    packaged: app.isPackaged,
    templates: () => templates.list().flatMap((t) => (t.imported ? [] : [t.id])),
    dayFile: join(app.getPath("userData"), "stats.json"),
    ...(env.statsLog ? { log: env.statsLog } : {}),
    send: async (url, key, body) => {
      await net.fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "App-Key": key },
        body,
        credentials: "omit",
      });
    },
  });
  stats.launched();
  // The first launch of a new version: an update was installed (Q367).
  const versionFile = join(app.getPath("userData"), "version");
  const lastVersion = existsSync(versionFile) ? readFileSync(versionFile, "utf8").trim() : undefined;
  if (updatedSince(lastVersion, app.getVersion())) stats.track("update_installed");
  if (lastVersion !== app.getVersion()) writeFileSync(versionFile, app.getVersion());
  const windowBackground = () => (nativeTheme.shouldUseDarkColors ? "#121212" : "#fafafa");
  const titleBarOverlay = () => ({
    color: windowBackground(),
    symbolColor: nativeTheme.shouldUseDarkColors ? "#e5e5e5" : "#262626",
    height: 52,
  });
  // On Windows and Linux, wider by about the room the preview's bar keeps for the window's buttons (the title
  // bar area's, pr-controls-*), or the bar would open folded into its menu; never wider than the screen.
  const width =
    process.platform === "darwin" ? 1440 : Math.min(1440 + 144, displays.getPrimaryDisplay().workAreaSize.width);
  const win = new BrowserWindow({
    width,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: "Spaka",
    // macOS: the traffic lights over the interface. Windows and Linux: their buttons drawn
    // over the interface too, in the window's colors, at the top right or, on Linux, where the desktop puts them.
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 16, y: 18 } }
      : { titleBarStyle: "hidden" as const, titleBarOverlay: titleBarOverlay() }),
    backgroundColor: windowBackground(),
    webPreferences: {
      preload: join(here, "../preload/app.cjs"),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: !env.background,
    },
  });

  // The interface is one document and never navigates away.
  win.webContents.on("will-navigate", (details) => {
    if (details.url !== win.webContents.getURL()) details.preventDefault();
  });
  // A search's Google Search Suggestions open their search in the maker's browser (Q424); nothing else opens.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleSearch(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  // Opening Spaka again (its shortcut, its icon) brings the window back rather than a second app.
  app.on("second-instance", () => {
    if (win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    console.error("[spaka] interface process gone:", details.reason);
  });
  // A background run shows its window only if asked to, without the focus: on
  // Windows a window never shown draws nothing, which checks there need.
  if (!env.background) win.once("ready-to-show", () => (env.showInactive ? win.showInactive() : win.show()));
  else if (env.showInactive) win.once("ready-to-show", () => win.showInactive());

  const ipc = createIpc(() => [win]);
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  // The settings are a panel over the window (Q123), opened with ⌘, or from the sidebar.
  const openSettings = (page?: SettingsPage) =>
    ipc.emit("settings:show", page && SETTINGS_PAGES.includes(page) ? { page } : {});
  const dialogParent = () => win;
  // A system notification when the agent finishes while Spaka is not in front (Q125).
  const notifyDone = (projectId: string, status: string, error?: string) => {
    if (env.background || win.isFocused() || !settings.get().notifyDone || !Notification.isSupported()) return;
    const name = projects.list().find((p) => p.id === projectId)?.name ?? t.app.name;
    const body =
      status === "done" ? t.notify.done : status === "stopped" ? t.notify.stopped : (error ?? t.notify.failed);
    const note = new Notification({ title: name, body, silent: false });
    note.on("click", () => {
      win.show();
      win.focus();
    });
    note.show();
  };
  // A question of the agent's notifies as a finished turn does (Q292).
  const notifyWaiting = (projectId: string, kind: "question" | "plan") => {
    if (env.background || win.isFocused() || !settings.get().notifyDone || !Notification.isSupported()) return;
    const name = projects.list().find((p) => p.id === projectId)?.name ?? t.app.name;
    const body = kind === "plan" ? t.notify.plan : t.notify.question;
    const note = new Notification({ title: name, body, silent: false });
    note.on("click", () => {
      win.show();
      win.focus();
      if (current?.id !== projectId) void opened(projects.open(projectId));
    });
    note.show();
  };
  // The interface's text size (Q125): the whole interface is drawn larger or smaller; the website is not.
  const applyTextSize = () => win.webContents.setZoomFactor(zoomFor(settings.get().textSize));
  win.webContents.on("did-finish-load", applyTextSize);
  nativeTheme.on("updated", () => {
    win.setBackgroundColor(windowBackground());
    if (process.platform !== "darwin") win.setTitleBarOverlay(titleBarOverlay());
  });
  // The app's menus and their shortcuts (Q335).
  Menu.setApplicationMenu(
    buildMenu({
      send: (command) => ipc.emit("menu:command", command),
      settings: () => ipc.emit("settings:show", { toggle: true }),
      about: () => openSettings("about"),
      textSize: (step) => {
        const sizes = TEXT_SIZES;
        const now = sizes.indexOf(settings.get().textSize);
        const textSize = step === 0 ? "medium" : sizes[Math.max(0, Math.min(sizes.length - 1, now + step))];
        if (!textSize || textSize === settings.get().textSize) return;
        ipc.emit("settings:changed", settings.set({ textSize }));
        applyTextSize();
      },
      askAgent: () => ipc.emit("conversation:prefill", t.help.ask),
      development: !app.isPackaged,
    }),
  );
  const projects = new Projects(app.getPath("userData"), env.projectsDir);
  // The first start with the tour: a maker who already has websites never sees it open by itself (Q340).
  settings.settleTour(projects.list().length > 0);
  // And with the welcome screen: one who has websites has connected an account before (Q771).
  settings.settleWelcome(projects.list().length > 0);
  /** The tour opens by itself once, when the maker's first website is built (Q328, Q336). */
  const maybeTour = (projectId: string, moment: Omit<TourMoment, "seen" | "shown" | "hasPage">) => {
    const shown = projectId === current?.id;
    const hasPage = shown && (preview.runtime?.routes().length ?? 0) > 0;
    if (opensTour({ ...moment, seen: settings.get().tourSeen, shown, hasPage })) ipc.emit("tour:start");
  };
  // The gallery's blocks (Q92), shipped beside the app like its skills.
  const gallery = new Gallery(app.isPackaged ? join(process.resourcesPath, "gallery") : join(here, "../../gallery"));
  // The gallery's search, one per kit: an app's blocks for a project in Basecoat, a website's otherwise (Q717).
  const indexes = new Map<Kit, BlockIndex>();
  const blockIndex = (kit: Kit) => {
    let index = indexes.get(kit);
    if (!index) {
      index = new BlockIndex(gallery.of(kit));
      indexes.set(kit, index);
    }
    return index;
  };
  // The open project's blocks (Q235): its own design's first, then the gallery's of its kit.
  let current: ProjectInfo | undefined;
  const blocks = new ProjectBlocks(
    gallery,
    () => current?.path,
    () => (current ? readSiteField(current.path).kit : "daisyui"),
  );
  /** find_blocks for a project: its own design's blocks first (Q235), read afresh, then the gallery's of its kit. */
  const findBlocksIn = (root: string) => (query: string, kind: string | undefined, limit: number | undefined) =>
    findWithDesign(
      new BlockIndex(new ProjectBlocks(gallery, () => root).designBlocks()),
      blockIndex(readSiteField(root).kit),
      query,
      { kind, limit },
    );
  // The open fonts the Theme tab offers (Q93), shipped the same way.
  const fonts = new Fonts(app.isPackaged ? join(process.resourcesPath, "fonts") : join(here, "../../fonts"));
  let contentTimer: NodeJS.Timeout | undefined;
  const preview: Preview = new Preview(win, {
    // A site's server modules run in a process of their own (ADR 0014), their files and database in Spaka's data.
    serverProcess: (project, { data, onSaid }) =>
      new ServerProcess({
        root: project.path,
        filesDir: join(app.getPath("userData"), "server-files", project.id),
        dbFile: join(app.getPath("userData"), "server-db", project.id, "data.sqlite"),
        hostFile: join(app.isPackaged ? join(process.resourcesPath, "hosts") : join(here, "../hosts"), "modules.mjs"),
        readable: [appBundle()],
        ...(sandbox || linux ? { confine: (sandbox ?? linux)!.confine } : {}),
        ...(env.taskMinuteMs ? { taskMinuteMs: env.taskMinuteMs } : {}),
        data,
        // The website's secrets alone, read at each start of the process (Q501), but those its plugins
        // keep from it (Q662), and its plugins' settings (Q664).
        secrets: () => sitePlugins.serverValues(current?.id === project.id ? current : project),
        onSaid,
        // The e-mails its modules send, kept, never sent (Q660).
        onMail: (mail) => {
          outbox.keep(project.id, mail);
          ipc.emit("outbox:changed", project.id);
        },
      }),
    block: async (id) => {
      const block = blocks.get(id);
      return block ? blockShown(block) : undefined;
    },
    font: (path) => fonts.path(path),
    // The modules of the packages the site's scripts import (ADR 0013).
    packageModule: (root, imports, url) => packageModules.served(root, imports, url),
    background: env.background,
    onState: (state) => ipc.emit("preview:state", state),
    // The Content tab reads again when a datasource or a media file changes,
    // or a template, which decides which page shows a list (Q210, Q211).
    onFileChanged: (path) => {
      blocks.changed(path);
      // package.json changed by hand is installed by the rules (Q491); the agent's changes are checked as it makes them (Q536).
      if (path === "package.json") packagesChanged();
      if (!/^(data|media|pages|parts|\.spaka\/test-records)\//.test(path)) return;
      clearTimeout(contentTimer);
      contentTimer = setTimeout(() => ipc.emit("content:changed"), 80);
    },
    // The "All pages" thumbnails (Q132): a click opens the page; the pointer over one raises it.
    onThumb: (route, action) => {
      if (action === "click") void preview.openPage(route);
      else if (action === "enter") ipc.emit("preview:hover", route);
      else if (action === "leave") ipc.emit("preview:hover", null);
      else if (action === "menu") pageMenu(route);
    },
    onPicture: (route, url) => ipc.emit("preview:picture", { route, url }),
    // Next or Skip on the tour's bubble in the page (Q337); Stop on the pill of the agent at work (Q391).
    onPageEvent: (event) => {
      if (event.type === "tour") ipc.emit("tour:action", event.action);
      if (event.type === "stop" && current) void agent.stop(current.id);
    },
    onView: (view) => writeViewData({ ...viewData(), view }),
    onZoom: (zoom) => ipc.emit("preview:zoom", zoom),
    onZoomReady: (ready) => ipc.emit("preview:zoom-ready", ready),
    // Once per website, the preview goes to all its pages when the agent begins the second (Q131).
    onManyPages: () => {
      const data = viewData();
      if (data.switched || !current) return;
      writeViewData({ ...data, switched: true });
      void preview.setView("pages");
    },
    invokes: {
      "preview:edit": (action) => editor.edit(action),
      "preview:edit-info": (file, at, record) => editor.info(file, at, record),
      "preview:pick-image": () => pickImage(),
      "preview:to-edit": () => preview.setMode("edit"),
      "preview:comment-save": (comment) => commentsChanged(current && comments.save(current.id, comment)),
      "preview:comment-remove": (id) => commentsChanged(current && comments.remove(current.id, id)),
      "preview:comments-send": () => sendComments(),
      "preview:comments-discard": () => void discardComments(),
    },
  });
  const peek = new BlockPeek(win, () => preview.origin);
  const tips = new TipOverlay(win);
  await preview.start();
  // The templates a new website may start from (Q245, Q249): Spaka's, from
  // templates.spaka.app once packaged (their catalogue and pictures shipped
  // with the app, a template downloaded when it is needed, Q247, Q560) or from
  // the repository's folder in development, and the maker's imported ones; one
  // is shown large by a viewer of its own.
  const published = env.templatesUrl ?? (app.isPackaged ? TEMPLATES_URL : undefined);
  const templates = new TemplateLibrary(
    published
      ? {
          url: published,
          snapshot:
            env.templatesSnapshot ??
            (app.isPackaged
              ? join(process.resourcesPath, "templates-catalogue")
              : join(here, "../../templates-catalogue")),
          cache: join(app.getPath("userData"), "template-cache"),
          app: app.getVersion(),
        }
      : { folder: join(here, "../../templates") },
    join(app.getPath("userData"), "templates"),
  );
  void templates.refresh().then((changed) => changed && ipc.emit("templates:changed"));
  /** For automated checks: what a dialog would have answered. */
  const checks: { importPath?: string } = {};

  // The agent (ADR 0002, 0007, 0010). Its configuration, sign-in and
  // conversations live in the app's data, never in the maker's own Claude folder.
  const userData = app.getPath("userData");
  const binary = agentBinary();
  const launcher = nodeLauncher(userData);
  // On Windows, Spaka's sandbox (ADR 0019): its SID granted the projects, the
  // agent's temporary folder and the app's own, at once and in the background.
  const sandbox = windowsTools
    ? (() => {
        const tools = windowsTools;
        // The agent's own temporary folder: the maker's is not granted.
        // By its long name: the system's temporary folder often comes as a short one.
        const made = join(app.getPath("temp"), "Spaka", "agent");
        mkdirSync(made, { recursive: true });
        const agentTmp = longPath(made);
        mkdirSync(env.projectsDir, { recursive: true });
        const confine = windowsConfine(tools, homedir(), {
          write: [env.projectsDir, agentTmp],
          read: [...launcher.readable, app.isPackaged ? join(process.resourcesPath, "hosts") : join(here, "../hosts")],
        });
        confine.ready.catch((error: Error) => console.error(`Spaka's sandbox: ${error.message}`));
        return { tools, confine, agentTmp };
      })()
    : undefined;
  // Whether Spaka's sandbox holds, for the interface (Q819): on Linux, as its checks say; elsewhere it does.
  // A check's stand-in for a sandbox that does not start: what the Linux check would say.
  const refused = env.background && env.sandboxRefuses;
  const refusal = (words: string): SandboxFailure => ({ state: "failed", cause: sandboxCause(words), words });
  // The last failure stands while a check runs after it: nothing starts the agent meanwhile (Q816).
  let sandboxFailure: SandboxFailure | undefined = refused ? refusal(refused) : undefined;
  let sandboxChecking = !!linuxTools && !refused;
  const sandboxState = (): SandboxState =>
    sandboxChecking
      ? { state: "checking", ...(sandboxFailure ? { failed: sandboxFailure } : {}) }
      : (sandboxFailure ?? { state: "ready" });
  // Antigravity's own place in Spaka's data: its settings, its sign-in, its conversations (Q796).
  const agyHome = process.env.SPAKA_AGY_HOME || join(userData, "antigravity");
  // On Linux, Spaka's sandbox (ADR 0025), tried at once and in the background: a
  // program that needs it waits for the answer, and is refused when it is no (Q816).
  const linux = linuxTools
    ? (() => {
        // The agent's own temporary folder, made anew at each start: the system's is every account's.
        const tmp = join(userData, "agent-tmp");
        const agyTmp = besideHome(agyHome, "tmp");
        for (const dir of [tmp, agyTmp]) {
          const notFresh = freshFolder(dir);
          if (notFresh) log("app", "agent's temporary folder not made anew", { error: notFresh });
        }
        // The maker's folders that the desktop may have outside the home.
        const named = (
          ["appData", "desktop", "documents", "downloads", "music", "pictures", "videos"] as const
        ).flatMap((name) => {
          try {
            return [app.getPath(name)];
          } catch {
            return [];
          }
        });
        // The projects opened from elsewhere too: one's agent sees no other.
        const hidden = () =>
          placesToHide({
            home: homedir(),
            dataDir: userData,
            projectsDir: env.projectsDir,
            projects: projects.folders(),
            named,
            env: process.env,
          });
        const confine = linuxConfine(linuxTools, {
          hidden,
          checkDir: userData,
          node: { executable: process.execPath, readable: [appBundle()] },
          onState: (state) => {
            // A check's stand-in for a refused sandbox is all the interface hears.
            if (refused) return;
            sandboxChecking = state.state === "checking";
            if (state.state === "failed") sandboxFailure = state;
            if (state.state === "ready") sandboxFailure = undefined;
            ipc.emit("sandbox:changed", sandboxState());
          },
        });
        confine.check().catch((error: Error) => {
          console.error(`Spaka's sandbox: ${error.message}`);
          log("app", "sandbox not started", { error: error.message });
        });
        return {
          confine,
          tmp,
          // Claude's shell, its arguments in a folder of Spaka's that no confined program sees.
          claude: claudeShell(linuxTools, confine, join(userData, "agent-shell"), { read: launcher.readable, tmp }),
          agy: { confine, tmp: agyTmp, emptied: confine.emptied },
        };
      })()
    : undefined;
  // A website's packages (ADR 0013): Spaka's own pnpm, and its rules on public signals (Q500).
  const packages = new Packages({
    folders: pnpmFolders(userData),
    nodeBinDir: launcher.binDir,
    ...(env.packagesFixture ? { fetch: fixtureFetch(env.packagesFixture) } : {}),
  });
  // The packages in the browser (ADR 0013): a module for each package the scripts
  // import, made by Spaka's Rolldown, kept for every website.
  const packageModules = new PackageModules({
    cacheDir: join(userData, "package-modules"),
    tools: () => ensureRolldown({ folders: pnpmFolders(userData), nodeBinDir: launcher.binDir }),
  });
  const importsOf = (path: string) => siteAssets(diskSource(path)).assets.packages ?? [];
  /** A website's modules made ahead, so that its pages wait for none; Spaka's Rolldown installed with its first package. */
  const makeModules = (path: string) => {
    const imports = importsOf(path);
    if (imports.length) void packageModules.modules(path, imports).catch(() => {});
    else if (packages.list(path).length)
      void ensureRolldown({ folders: pnpmFolders(userData), nodeBinDir: launcher.binDir }).catch(() => {});
  };
  const agentEnv = () => {
    const base = cleanEnv();
    return {
      ...(sandbox
        ? {
            // Windows: the shell is PowerShell under Spaka's sandbox (Q606), its
            // stand-ins first on the PATH, in the agent's own temporary folder.
            ...withPathFirst(withPathFirst(base, launcher.binDir), sandbox.tools.shellDir),
            ...standInEnv(),
            CLAUDE_CODE_USE_POWERSHELL_TOOL: "1",
            TEMP: sandbox.agentTmp,
            TMP: sandbox.agentTmp,
          }
        : withPathFirst(base, launcher.binDir)),
      // Linux: the agent's temporary folder, where its shell has it as /tmp too.
      ...(linux ? { TMPDIR: linux.tmp } : {}),
      CLAUDE_CONFIG_DIR: env.agentConfigDir ?? join(userData, "agent"),
      // Back to the project folder after each shell command: a cd the agent
      // leaves behind would send its next relative paths astray (Q220).
      CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR: "1",
      // Claude's Glob reads ignore files, as its Grep does: the project's
      // .ignore then keeps the installed packages out of both (ADR 0013).
      CLAUDE_CODE_GLOB_NO_IGNORE: "false",
      // The card of pages waits for the maker as long as they take (Q302): a day.
      MCP_TOOL_TIMEOUT: String(24 * 3600 * 1000),
    };
  };
  // Skills (ADR 0010): shipped with the app, the maker's for every project, the project's own.
  const skills = new Skills(
    app.isPackaged ? join(process.resourcesPath, "skills") : join(here, "../../skills"),
    join(userData, "skills"),
  );
  // Secrets are encrypted by the system keychain. A background launch is a
  // check: it never touches the keychain, which could show a dialog.
  const system: Vault = env.background
    ? {
        // Chromium's prefix when no keyring answers, for a check of that computer (Q820).
        encrypt: async (text) =>
          Buffer.from(`${env.noKeyring ? "v10" : ""}check:${Buffer.from(text).toString("base64")}`),
        decrypt: async (data) => Buffer.from(data.toString().replace(/^(v10)?check:/, ""), "base64").toString(),
      }
    : {
        encrypt: (text) => safeStorage.encryptStringAsync(text),
        // Data encrypted by the synchronous API of earlier versions is read too.
        decrypt: async (data) => (await safeStorage.decryptStringAsync(data)).result,
      };
  // On Linux without a keyring, a key of Spaka's own, in its data, hidden from every confined program (Q820).
  const vault: KeyringVault =
    process.platform === "linux" || env.noKeyring
      ? linuxVault(system, join(userData, "vault-key"))
      : { ...system, keyring: async () => true };
  const connectors = new Connectors(userData, vault);
  // Each website's management token, for its published site (Q183).
  const tokens = new ManagementTokens(userData, vault);
  // The maker's Spaka account, for publishing at <name>.spaka.page (Q576, Q581).
  const spakaAccount = new SpakaAccount({
    userData,
    vault,
    device: () => deviceName(hostname()),
    ...(env.hostingApi ? { api: env.hostingApi } : {}),
    onChange: (state) => ipc.emit("spaka:account", state),
  });
  ipc.handle("spaka:account", () => spakaAccount.state());
  ipc.handle("spaka:sign-in", (email) => {
    if (typeof email !== "string") throw new Error("No e-mail address.");
    // The account's event says how it ends: signed in, or why not.
    void spakaAccount.signIn(email).catch(() => undefined);
    return spakaAccount.state();
  });
  ipc.handle("spaka:cancel-sign-in", () => {
    spakaAccount.cancelSignIn();
    return spakaAccount.state();
  });
  ipc.handle("spaka:sign-out", async () => {
    await spakaAccount.signOut();
    return spakaAccount.state();
  });
  ipc.handle("spaka:sites", async () => {
    try {
      return (await spakaAccount.account()).sites;
    } catch {
      return null;
    }
  });
  // In a check whose fake GitHub answers at once, GitHub's waits are shortened (SPAKA_GITHUB_SECOND_MS).
  const githubSecondMs = env.githubSecondMs;
  const githubWait = githubSecondMs
    ? {
        wait: (ms: number, signal?: AbortSignal) =>
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, (ms * githubSecondMs) / 1000);
            signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              resolve();
            });
          }),
      }
    : {};
  // The maker's GitHub account, for GitHub Pages (Q587, Q589).
  const github = new GitHubAccount({
    userData,
    vault,
    ...(env.github ? { web: env.github, api: env.github } : {}),
    ...githubWait,
    onChange: (state) => ipc.emit("github:account", state),
  });
  // The open website kept in step with a git repository of the maker's (Q720-Q731): its connection, then its sync at work.
  const gitSync = new GitSync({
    dataFor: (id) => projects.dataFor(id),
    vault,
    githubToken: () => github.token(),
  });
  let syncer: Syncer | undefined;
  ipc.handle("github:account", () => github.state());
  ipc.handle("github:connect", () => {
    // The account's event says how it ends: connected, or why not.
    void github.connect().catch(() => undefined);
    return github.state();
  });
  ipc.handle("github:cancel", () => {
    github.cancel();
    return github.state();
  });
  ipc.handle("github:disconnect", () => {
    github.disconnect();
    return github.state();
  });
  ipc.handle("github:check", async () => {
    if (github.login()) await github.findInstall().catch(() => undefined);
    return github.state();
  });
  ipc.handle("github:open", (page) => {
    const code = github.codePage();
    // In the background, the checks leave the clipboard of the person working on the same machine alone.
    if (page === "code" && code && !env.background) clipboard.writeText(code.code);
    const url = page === "code" ? code?.url : page === "install" ? github.installUrl() : github.manageUrl();
    if (url && !env.background) void shell.openExternal(url);
  });
  // Each website's secrets, for its server modules and its exports (Q501, Q558).
  const siteSecrets = new SiteSecrets(userData, vault);
  // The e-mails the websites' modules send in the preview (Q660).
  const outbox = new Outbox((id) => projects.dataFor(id));
  // The website's plugins as its settings show them, each in a page of its own (Q661), their setup run by Spaka (Q663).
  const sitePlugins = pluginPages({
    secrets: siteSecrets,
    dataFor: (id) => projects.dataFor(id),
    setupHost: join(app.isPackaged ? join(process.resourcesPath, "hosts") : join(here, "../hosts"), "plugin-setup.mjs"),
    hosting: {
      dnsRecords: (site) => spakaHosting.dnsRecords(site),
      setDnsRecords: (site, owner, records) => spakaHosting.setDnsRecords(site, owner, records),
    },
    onLine: (plugin, text) => console.log(`[${plugin} setup] ${text}`),
  });
  // Free images for the agent and the maker (Q150); a folder of made-up ones for the checks.
  const images: ImageFinder = env.imagesFixture ? new FixtureImages(env.imagesFixture) : new ImageSearch();
  // The images generated in each website's turn, at most GENERATIONS_A_TURN (Q426).
  const generatedThisTurn = new Map<string, number>();
  /** The model that generates a website's images now, if an account for it is connected (Q423, Q427). */
  const imageModelOf = (project: { model?: string }) =>
    imageModelFor(
      settings.get().imageModel,
      project.model ?? "",
      env.imagesGenerated ? ["gemini"] : piAccounts.connected(),
    );
  /** How an account that generates images is reached. */
  const imageCredentials = (account: ImageAccount): ImageCredentials | undefined => {
    const key = piAccounts.apiKey(account);
    if (!key) return undefined;
    if (account !== "vertex" || key !== GCLOUD_SIGN_IN) return { account, key } as ImageCredentials;
    const gcloud = piAccounts.vertexGcloud();
    return gcloud ? { account: "vertex", project: gcloud.project, location: gcloud.location } : undefined;
  };
  /** generate_image for a website (Q423-Q429): the settings' model, its account, the turn's limit. */
  const generateFor =
    (project: { id: string; path: string; model?: string }) =>
    async (input: Parameters<typeof generateIntoMedia>[2], signal?: AbortSignal) => {
      const model = imageModelOf(project);
      if (!model) return "No account that generates images is connected: use find_images instead.";
      const used = generatedThisTurn.get(project.id) ?? 0;
      if (used >= GENERATIONS_A_TURN)
        return `${GENERATIONS_A_TURN} images were generated in this turn already: ask the maker before generating more.`;
      generatedThisTurn.set(project.id, used + 1);
      const made = imageModelForRequest(model, input.references?.length ?? 0);
      const { account, model: id } = splitImageModel(made);
      return generateIntoMedia(project.path, made, input, async (request): Promise<GeneratedImage> => {
        if (env.imagesGenerated) return plainImage(request.aspect);
        const credentials = imageCredentials(account);
        if (!credentials) throw new Error("The account for images is no longer connected.");
        return generateImage(credentials, id, request, signal);
      });
    };
  // This website's palettes (Q566): the agent's, kept for each website in Spaka's data, beside Site's own.
  const paletteLibraries = new Map<string, PaletteLibrary>();
  const paletteLibraryFor = (projectId: string) => {
    let library = paletteLibraries.get(projectId);
    if (!library) {
      library = new PaletteLibrary(join(projects.dataFor(projectId), "palettes.json"));
      paletteLibraries.set(projectId, library);
    }
    return library;
  };
  // What Spaka gives a project's agent, whichever layer runs it (ADR 0012): its tools and its checks.
  const kitFor = (project: { id: string; path: string; model?: string }): AgentKit => {
    const checks = new TurnChecks(
      project.path,
      () =>
        // Its dependencies and its spaka field, which only Spaka changes (Q536, Q715).
        [packages.putBackAfterAgent(project.path), putBackSiteField(project.path)].filter(Boolean).join("\n\n") ||
        undefined,
    );
    return {
      checks,
      tools: {
        // Packages, judged by Spaka's rules, the maker asked in the grey zone (Q491, Q493, Q536).
        addPackage: async (name, version, signal) => {
          const answer = await packages.add(
            project.path,
            name,
            version,
            async (grey, asking) => {
              const card = greyCard(grey);
              return greyAnswer(card, await agent.askQuestions(project.id, [card], asking));
            },
            signal,
            // One of Spaka's plugins: Spaka asks the maker for its required secrets not yet given (Q658).
            async (plugin, asking) => {
              const given: Record<string, boolean> = {};
              for (const secret of requiredSecrets(plugin)) {
                if (!siteSecrets.has(project.id, secret.name) && !asking?.aborted)
                  await agent.askSecret(
                    project.id,
                    { name: secret.name, purpose: secret.purpose, ...(secret.where ? { where: secret.where } : {}) },
                    asking,
                  );
                given[secret.name] = siteSecrets.has(project.id, secret.name);
              }
              ipc.emit("secrets:changed", project.id);
              return pluginAddedText(plugin, given);
            },
          );
          ipc.emit("packages:changed", project.id);
          makeModules(project.path);
          return answer;
        },
        // A secret the website's modules need: the maker gives it in a card, the agent learns only that (Q559).
        askSecret: async ({ name, purpose, where }, signal) => {
          if (!SECRET_NAME.test(name))
            return `${name} is not a secret's name: capitals, digits and underscores, starting with a letter (PAYMENT_KEY).`;
          if (siteSecrets.has(project.id, name))
            return `${name} is already set: the modules read it as env.${name}. The maker replaces it in the website's settings if need be.`;
          const got = await agent.askSecret(project.id, { name, purpose, ...(where ? { where } : {}) }, signal);
          if (got?.answer.kind === "secret" && siteSecrets.has(project.id, name))
            return `The maker gave ${name}: the website's server modules read it as env.${name}. You do not see its value; never ask for it in the conversation.`;
          return `The maker did not give ${name}${got ? " for now" : ""}. Leave the module able to run without it (it says what is missing), and tell the maker they can give it later in the website's settings, in Secrets.`;
        },
        // The preview's database made again, its migrations then its seeds played (Q636, Q652).
        resetDatabase: async () => {
          const errors = await preview.resetDatabase();
          if (errors === undefined)
            return "This website has no server modules running in the preview: nothing to reset.";
          return errors.length
            ? `The preview's database was made again, but:\n${errors.map((e) => `- ${e}`).join("\n")}`
            : "The preview's database was made again: its migrations applied, then its seeds played.";
        },
        // A module's scheduled task run now, what it printed in the preview's console too (Q637).
        runTask: async (name) => {
          const ran = await preview.runTask(name);
          const said = ran.said.length ? `\nIt printed:\n${ran.said.map((s) => `- ${s}`).join("\n")}` : "";
          if (ran.error !== undefined) return `server/${name}'s task failed: ${ran.error}${said}`;
          const value = ran.value === undefined ? "nothing" : JSON.stringify(ran.value);
          return `server/${name}'s task ran, and returned ${value}.${said}`;
        },
        // The website's kit (Q715): an app is written with Basecoat, chosen before its first page (ADR 0022).
        kit: {
          get: () => readSiteField(project.path).kit,
          set: async (kit) => setKit(project.path, kit, hasPages(project.path)),
        },
        // A palette the agent made: into theme.css and this website's palettes (Q566, ADR 0017).
        savePalette: async (palette) => savePalette(project.path, paletteLibraryFor(project.id), palette),
        removePackage: async (name, signal) => {
          const { text } = await packages.remove(project.path, name, signal);
          ipc.emit("packages:changed", project.id);
          return text;
        },
        ...(imageModelOf(project) ? { generateImage: generateFor(project) } : {}),
        // The title of the commit the turn becomes, when the website is connected to a git repository (Q726).
        ...(gitSync.settings(project.id)
          ? {
              titleTurn: (title: string) => {
                const line = title.trim().split("\n")[0]?.trim() ?? "";
                if (!line) return "The title is empty: give one short line saying what changed.";
                if (history?.projectId === project.id) history.title = line;
                return "This turn's commit will have that title.";
              },
            }
          : {}),
        look: (route, options) => preview.look(route, options),
        findBlocks: findBlocksIn(project.path),
        findImages: async (query, count) => imagesAnswer(query, await images.search(query, count)),
        useImage: (wanted) => addFoundImages(images, project.path, wanted),
        useBlocks: (input) => {
          const { text, samples, files } = useBlocks(project.path, input, (id) =>
            new ProjectBlocks(
              gallery,
              () => project.path,
              () => readSiteField(project.path).kit,
            ).get(id),
          );
          checks.placed(samples, files);
          return text;
        },
        // The card of pages of a template's adaptation (Q302), whichever agent shows it.
        choosePages: async (input, signal) => {
          const read = readPagesCard(project.path, input);
          if ("problem" in read) return read.problem;
          const got = await agent.askPages(project.id, read.pages, signal);
          if (!got) return NOT_ANSWERED;
          const text = pagesAnswered(project.path, read.pages, got.answer);
          emitAdaptation(project.id);
          return got.note ? `${text}\n\n${got.note}` : text;
        },
      },
    };
  };
  /** The open website's adaptation, for the list under the conversation (Q303). */
  const emitAdaptation = (projectId: string, finished = false) => {
    if (current?.id !== projectId) return;
    ipc.emit("adaptation:changed", { projectId, state: adaptationView(readAdaptation(current.path)), finished });
  };
  let agent: Agent;
  let connectorStateTimer: NodeJS.Timeout | undefined;
  // Spaka's own harness (ADR 0012): ChatGPT through Sign in with ChatGPT, the maker's OpenAI and Gemini keys.
  const piAccounts = new PiAccounts({
    dir: join(userData, "accounts"),
    vault,
    identity: {
      userAgent: { custom: `Spaka/${app.getVersion()}` },
      attribution: { name: "Spaka", url: "https://spaka.app" },
    },
    onChange: () => {
      if (!agent) return;
      agent.piAccountsChanged();
      ipc.emit("agent:status", agent.status());
      // An account that generates images, connected or let go: the agents start again with generate_image or without it.
      agent.refreshExtensions();
    },
    openBrowser: (url) => {
      if (url.startsWith("https://") && !env.background) void shell.openExternal(url);
    },
  });
  const auth = new AgentAuth({
    binary,
    env: agentEnv,
    keyFile: join(userData, "api-key.bin"),
    vault,
    onChange: (made) => void agent.signInChanged(made),
  });
  const signIns = new VaultSignIns(join(userData, "connector-sign-ins.bin"), vault);
  // What the vault keeps is read once, before anything asks for it.
  await Promise.all([
    connectors.load(),
    tokens.load(),
    spakaAccount.load(),
    github.load(),
    siteSecrets.load(),
    piAccounts.load(),
    auth.load(),
    signIns.load(),
  ]);
  /** Which of Spaka's tools a website's agent is given: changed, its session starts again with them. */
  const toolsKey = (project: { id: string; model?: string }) =>
    [imageModelOf(project) && "images", gitSync.settings(project.id) && "git"].filter(Boolean).join(",");
  // On Windows, under the restricted token of ADR 0019 with a SID of its own (Q809): its
  // folder, its Google token among it, no other confined program's; its temporary files beside it.
  const agyPlace = sandbox
    ? {
        confine: windowsConfine(sandbox.tools, homedir(), {}, "antigravity"),
        tmp: besideHome(agyHome, "tmp"),
      }
    : linux?.agy;
  // A stand-in for tests: a script the program named by SPAKA_AGY runs (a node on Windows).
  const agyScript = process.env.SPAKA_AGY_SCRIPT;
  const agy = new AgyAccount({
    home: agyHome,
    command: async (onProgress, signal) => ({
      cmd:
        process.env.SPAKA_AGY && process.env.SPAKA_AGY !== "1"
          ? process.env.SPAKA_AGY
          : await ensureAgy(userData, { onProgress, signal }),
      args: agyScript ? [agyScript] : [],
      ...(agyScript ? { readable: [dirname(agyScript)] } : {}),
    }),
    sandbox: true,
    place: agyPlace,
    // Wherever Spaka's sandbox runs it: macOS's profile, Windows' restricted token (slice 9), Linux's bubblewrap.
    available: process.platform === "darwin" || !!agyPlace,
    installed: () => (!!process.env.SPAKA_AGY && process.env.SPAKA_AGY !== "1") || existsSync(agyProgram(userData)),
    changed: () => agent && ipc.emit("agent:status", agent.status()),
    log: (line) => log("antigravity", line),
  });
  agent = new Agent({
    auth,
    session: {
      binary,
      readable: launcher.readable,
      // On Windows, Claude's PowerShell tool runs under Spaka's sandbox (Q606).
      ...(sandbox ? { tmpDir: sandbox.agentTmp, sandboxGrant: (grants: Grants) => sandbox.confine.grant(grants) } : {}),
      // On Linux, its Bash tool does (ADR 0025).
      ...(linux ? { tmpDir: linux.tmp, linuxShell: linux.claude } : {}),
      instructions: () => instructionsFor(settings.get().replyStyle),
      extraOptions: (project) => claudeExtras(kitFor(project)),
      connectors: [SPAKA_SERVER],
      toolsKey,
      skills,
      connectorServers: connectors,
      query: (env.agentReplay ? replayQuery(env.agentReplay, env.agentReplaySpeed) : query) as never,
      recorder: env.agentRecord ? new Recorder(env.agentRecord) : undefined,
    },
    pi: {
      accounts: piAccounts,
      replay: env.piReplay ? piReplay(env.piReplay, 100 * env.agentReplaySpeed) : undefined,
      deps: {
        kit: kitFor,
        toolsKey,
        instructions: (family, listed, search) => instructionsFor(settings.get().replyStyle, family, listed, search),
        env: agentEnv,
        readable: launcher.readable,
        // On Windows, the shell is PowerShell under Spaka's sandbox (Q606).
        ...(sandbox
          ? { windowsShell: { confine: sandbox.confine, powershell: windowsPowerShell(), tmp: sandbox.agentTmp } }
          : {}),
        ...(linux ? { linuxShell: linux } : {}),
        skills,
        // The maker's connectors, which Spaka connects itself for these models (Q277).
        connectorServers: connectors,
        signIns,
        recorder: env.piRecord ? new PiRecorder(env.piRecord) : undefined,
        onConnectorsChange: () => {
          clearTimeout(connectorStateTimer);
          connectorStateTimer = setTimeout(async () => ipc.emit("connectors:changed", await connectorList()), 100);
        },
        identity: {
          userAgent: { custom: `Spaka/${app.getVersion()}` },
          attribution: { name: "Spaka", url: "https://spaka.app" },
        },
      },
    },
    // Antigravity over ACP on the maker's Google AI plan (Q789-Q802). SPAKA_AGY names
    // another CLI to run, for a developer; Spaka's pinned copy otherwise (Q800).
    acp: {
      command: () => agy.command(),
      home: agyHome,
      kit: kitFor,
      instructions: (family, listed, search, ownImages) =>
        instructionsFor(settings.get().replyStyle, family, listed, search, ownImages),
      skills,
      sandbox: true,
      place: agyPlace,
      readable: launcher.readable,
    },
    agy,
    accountOrder: () => settings.get().accountOrder,
    modelsFile: join(userData, "claude-models.json"),
    dataFor: (id) => projects.dataFor(id),
    emitConversation: (projectId, event, seq) => {
      ipc.emit("conversation:event", { projectId, event, seq });
      if (event.type === "turn-start") generatedThisTurn.delete(projectId);
      // Editing by hand waits while the agent works on the project shown (Q91), and
      // comes back while it waits for the maker's answer (Q294).
      if (projectId === current?.id && PAUSING.has(event.type)) preview.setPaused(agentBusy(projectId));
      if (WAITING.has(event.type)) ipc.emit("agent:waiting", agent.waiting());
      if (event.type === "question" || event.type === "pages" || event.type === "plan")
        notifyWaiting(projectId, event.type === "plan" ? "plan" : "question");
      // An approved plan puts the selector back on Build (Q290, Q296).
      if (event.type === "plan-settled" && event.state === "approved") {
        const project = projects.update(projectId, { mode: "build" });
        if (current?.id === projectId) changed(project);
      }
      // The agent writes nothing while it waits for the maker either.
      if (
        projectId === current?.id &&
        (event.type === "turn-end" || event.type === "question" || event.type === "pages" || event.type === "plan")
      )
        preview.doneWriting();
      // A page type adapted waits for the maker to look at it; after the last one, the adaptation is over (Q303, Q307).
      if (event.type === "turn-end") {
        const path = projectId === current?.id ? current.path : projects.list().find((p) => p.id === projectId)?.path;
        const done = event.status === "done";
        if (path && readAdaptation(path)) {
          const { finished } = turnEnded(path, done);
          if (finished) agent.notice(projectId, t.adaptation.finished);
          emitAdaptation(projectId, finished);
          maybeTour(projectId, { done, adapting: true, adaptationFinished: finished });
        } else maybeTour(projectId, { done, adapting: false, adaptationFinished: false });
      }
      // A version of the project after each turn of the agent (decisions: history).
      if (event.type === "turn-end" && history?.projectId === projectId) {
        // Titled by the agent when the website is connected to a git repository (Q726).
        history.store.snapshot("turn", history.lastMessage ?? "", history.title ? { title: history.title } : {});
        history.title = undefined;
        emitHistory();
        // What came back from the git repository during the turn comes in now (Q725).
        syncer?.turnEnded();
      }
      if (event.type === "turn-end") notifyDone(projectId, event.status, event.error);
      if (event.type === "turn-end" && event.status === "failed")
        stats.track("error", { type: errorType(event.error, t.errors) });
      // The agent's next look starts from a fresh page (Q324).
      if (event.type === "turn-end" && projectId === current?.id) preview.endTurn();
      // What package.json lists once the agent is done: changed by hand meanwhile, it is installed now (Q491).
      if (event.type === "turn-end" && projectId === current?.id) void syncPackages(current);
    },
    emitStatus: (status) => ipc.emit("agent:status", status),
    onClaudeSignedIn: (at) => ipc.emit("settings:changed", settings.set({ claudeSignedInAt: at })),
    checkUrls: env.accountChecks === "off" ? false : env.accountChecks,
    // A replayed agent asks no model for a website's name: a check may give it one.
    ...(env.nameReply || env.agentReplay || env.piReplay ? { nameWith: async () => env.nameReply } : {}),
    // What the agent writes reaches the preview before the disk (ADR 0009).
    onAgentEvent: (projectId, event) => {
      if (tap && tap.projectId === projectId) tap.tap.handle(event);
      if (event.kind === "init" && projectId === current?.id) void followConnectors();
    },
  });
  let tap: { projectId: string; tap: FileTap } | undefined;
  let history: { projectId: string; store: History; lastMessage?: string; title?: string } | undefined;
  // What the agent is told before the next message (a return to an earlier version, edits by hand).
  // The maker's comments on the page, sent together as one message (Q95).
  const comments = new Comments();
  const commentsChanged = (list: PageComment[] | undefined) => {
    const now = list ?? [];
    preview.setComments(now);
    ipc.emit("comments:changed", now);
    return now;
  };
  const discardComments = () => {
    if (current) comments.clear(current.id);
    return commentsChanged([]);
  };
  /** No sandbox, no agent (Q816): every way to start or resume it asks first, before anything is changed. */
  const withSandbox = () => {
    if (sandboxFailure) throw new SandboxRefused(sandboxFailure.words);
  };
  const sendComments = () => {
    if (!current) return;
    const list = comments.list(current.id);
    if (!list.length) return;
    if (agent.isWorking(current.id)) throw new Error(t.editing.busy);
    // The comments are kept until they can be sent.
    withSandbox();
    const message = commentsMessage(list);
    discardComments();
    sendMessage(current, message.shown, message.forAgent);
  };
  const allNotes = new Map<string, AgentNotes>();
  const notesFor = (projectId: string) => {
    const notes = allNotes.get(projectId) ?? new AgentNotes();
    allNotes.set(projectId, notes);
    return notes;
  };
  // The maker's edits by hand, written by the app (Q90), each a snapshot of its own (Q94).
  const editor = new Editor({
    root: () => current?.path,
    block: (id) => blocks.get(id),
    busy: () => !!current && agentBusy(current.id),
    before: () => history?.store.snapshot("outside", ""),
    did: (what) =>
      stats.track(
        ({ page: "page_edit", block: "block_dropped", theme: "theme_changed", content: "content_changed" } as const)[
          what
        ],
      ),
    changed: (change) => {
      history?.store.snapshot("hand", change.label);
      if (current) notesFor(current.id).changed(change);
      emitHistory();
    },
  });
  const historyEntries = (): HistoryEntry[] => {
    if (!history) return [];
    const list = history.store.list();
    const now = history.store.scan();
    const same = (files: Record<string, string>) =>
      Object.keys(files).length === Object.keys(now).length && Object.entries(files).every(([k, v]) => now[k] === v);
    return list.map((s, i) => ({
      id: s.id,
      at: s.at,
      kind: s.kind,
      label: s.label,
      current: i === list.length - 1 && same(s.files),
    }));
  };
  const emitHistory = () => {
    if (!history) return;
    ipc.emit("history:changed", { projectId: history.projectId, entries: historyEntries() });
    // The website changed: the sidebar's "Last updated" order follows (Q393).
    ipc.emit("projects:changed", projects.list());
  };
  const goBack = (id: string | undefined) => {
    if (!history || !current) throw new Error("No project is open.");
    if (agent.isWorking(current.id)) throw new Error("The agent is working: stop it first.");
    if (!id) return historyEntries();
    const snapshot = history.store.restore(id);
    notesFor(current.id).restored(snapshot.label);
    agent.notice(current.id, t.history.notice(snapshot.label || t.history.start));
    emitHistory();
    return historyEntries();
  };
  const tapFor = (project: ProjectInfo) => ({
    projectId: project.id,
    tap: new FileTap({
      root: project.path,
      read: (rel) => preview.overlay?.read(rel),
      set: (rel, content) =>
        content === undefined ? preview.overlay?.delete(rel) : preview.overlay?.set(rel, content),
      changed: (final) => preview.refresh(final),
      follow: (rel) => preview.follow(rel),
    }),
  });
  if (!env.agentReplay) void agent.checkSignIn();
  // The keys are tried once their accounts are read (Q776).
  void piAccounts.load().then(() => agent.checkAccounts({ signIn: false }));

  // A website's view in the preview, and whether it already went to all its pages on its own (Q131).
  type ViewData = { view?: PreviewView; switched?: boolean };
  const viewFile = () => current && join(projects.dataFor(current.id), "preview.json");
  const viewData = (): ViewData => {
    const file = viewFile();
    try {
      return file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    } catch {
      return {};
    }
  };
  const writeViewData = (data: ViewData) => {
    const file = viewFile();
    if (file) writeFileSync(file, JSON.stringify(data));
  };
  // A skill added, removed or written by the agent reaches the interface, and
  // the agent with the maker's next message.
  let skillWatchers: FSWatcher[] = [];
  let skillsTimer: NodeJS.Timeout | undefined;
  const skillsChanged = () => {
    clearTimeout(skillsTimer);
    skillsTimer = setTimeout(() => {
      ipc.emit("skills:changed", skills.list(current?.path));
      agent.refreshExtensions();
    }, 300);
  };
  // Connectors: their definitions with their state here, and how the agent's kit sees them.
  const connectorList = async (): Promise<ConnectorInfo[]> => {
    const live = current ? await agent.connectorStatus(current.id) : [];
    return connectors.list(current).map((c) => {
      const status = c.state === "on" ? live.find((s) => s.name === c.name) : undefined;
      return status ? { ...c, status: status.status as ConnectorInfo["status"], error: status.error } : c;
    });
  };
  let connectorsTimer: NodeJS.Timeout | undefined;
  const connectorsChanged = () => {
    clearTimeout(connectorsTimer);
    connectorsTimer = setTimeout(async () => {
      agent.refreshExtensions();
      ipc.emit("connectors:changed", await connectorList());
    }, 300);
  };
  /** After the agent starts, its connectors connect: the interface follows until none is pending. */
  const followConnectors = async () => {
    for (let i = 0; i < 40; i++) {
      const list = await connectorList();
      ipc.emit("connectors:changed", list);
      if (!list.some((c) => c.status === "pending")) return;
      await new Promise((r) => setTimeout(r, 500));
    }
  };
  /** While the maker signs in in their browser, the interface follows the connector until it no longer asks. */
  const followSignIn = async (name: string) => {
    for (let i = 0; i < 300; i++) {
      const list = await connectorList();
      ipc.emit("connectors:changed", list);
      const status = list.find((c) => c.name === name)?.status;
      if (status && status !== "needs-auth" && status !== "pending") return;
      await new Promise((r) => setTimeout(r, 1000));
    }
  };
  const watchSkills = (project: ProjectInfo | undefined) => {
    for (const watcher of skillWatchers) watcher.close();
    skillWatchers = [];
    const appSkills = join(userData, "skills");
    mkdirSync(appSkills, { recursive: true });
    const watched: [string, (name: string) => boolean][] = [[appSkills, () => true]];
    if (project)
      watched.push([
        join(project.path, ".spaka"),
        (name) => {
          if (name.startsWith("connectors")) connectorsChanged();
          return name.startsWith("skills");
        },
      ]);
    for (const [dir, relevant] of watched) {
      try {
        skillWatchers.push(
          watch(dir, { recursive: true }, (_event, name) => relevant(String(name ?? "")) && skillsChanged()),
        );
      } catch {
        // A folder that cannot be watched: changes are picked up at the next start.
      }
    }
  };
  /**
   * A package.json changed by hand, or at a website's opening: what it lists
   * installed by the rules, those refused taken out, each change in a notice
   * (Q491, Q536, Q540). The agent's own changes wait for its turn's end.
   */
  const syncPackages = async (project: { id: string; path: string }) => {
    try {
      const report = await packages.sync(project.path);
      makeModules(project.path);
      if (!report) return;
      for (const text of syncNotices(report)) agent.notice(project.id, text);
      ipc.emit("packages:changed", project.id);
      // The import map's versions may have changed: the page loads again if they did.
      if (project.id === current?.id) preview.refresh(true);
    } catch (error) {
      agent.notice(project.id, t.packages.failed((error as Error).message));
    }
  };
  let packagesTimer: NodeJS.Timeout | undefined;
  const packagesChanged = () => {
    clearTimeout(packagesTimer);
    packagesTimer = setTimeout(() => {
      if (current && !agent.isWorking(current.id)) void syncPackages(current);
    }, 300);
  };
  /** For checks: ends once the packages of the website opened last are installed (Q818). */
  let packagesIn: Promise<void> = Promise.resolve();
  /** At a website's opening: its packages installed, then their known flaws, each told once (Q521, Q538). */
  const packagesAtOpen = async (project: { id: string; path: string }) => {
    packagesIn = syncPackages(project);
    await packagesIn;
    let notices: ReturnType<typeof flawNotices>;
    try {
      notices = flawNotices(await packages.flaws(project.path));
    } catch {
      // OSV out of reach: the flaws are looked for again at the next opening, and before each export.
      return;
    }
    const told = new Set(agent.conversation(project.id).flatMap((item) => (item.kind === "notice" ? [item.text] : [])));
    for (const { text, action } of notices) if (!told.has(text)) agent.notice(project.id, text, action);
  };
  /** The open website's Git sync at work, when it is connected (Q725): checked now, then every 5 minutes. */
  const startSync = (project: ProjectInfo) => {
    if (!gitSync.settings(project.id)) {
      ipc.emit("git-sync:status", null);
      return;
    }
    syncer = new Syncer({
      project,
      gitSync,
      history: {
        snapshot: (kind, label) =>
          history?.projectId === project.id ? history.store.snapshot(kind, label) : undefined,
        list: () => (history?.projectId === project.id ? history.store.list() : []),
      },
      busy: () => agentBusy(project.id),
      onStatus: (status) => ipc.emit("git-sync:status", status),
      onReceived: (changed) => {
        if (current?.id !== project.id) return;
        emitHistory();
        notesFor(project.id).fromRepository(changed);
        preview.refresh(true);
        // A package.json that came back installs what it lists (Q536).
        if (changed.includes("package.json")) void syncPackages(current);
      },
    });
    syncer.start();
  };
  const opened = async (opening: ProjectInfo) => {
    // A record being written in the Content tab gets its version first (Q162).
    editor.leaveRecord();
    // A model taken off Spaka's list gives way to the latest of its family (Q399).
    const replacement = claudeReplacement(opening.model);
    const project = replacement ? projects.update(opening.id, { model: replacement }) : opening;
    current = project;
    watchSkills(project);
    agent.open(project);
    if (replacement)
      agent.notice(
        project.id,
        t.conversation.modelRetired(claudeModelName(opening.model), claudeModelName(replacement)),
      );
    preview.setPaused(agentBusy(project.id));
    // The view the maker left this website in (Q131).
    void preview.setView(viewData().view ?? "page", { animate: false });
    await preview.open(project);
    commentsChanged(comments.list(project.id));
    tap = tapFor(project);
    syncer?.close();
    syncer = undefined;
    history = {
      projectId: project.id,
      store: new History(projects.dataFor(project.id), project.path, (snapshot) => syncer?.committed(snapshot)),
    };
    startSync(project);
    history.store.snapshot("start", "");
    emitHistory();
    ipc.emit("project:opened", project);
    ipc.emit("projects:changed", projects.list());
    emitAdaptation(project.id);
    void packagesAtOpen(project);
    return project;
  };
  const changed = (project: ProjectInfo) => {
    current = project;
    ipc.emit("project:opened", project);
    return project;
  };

  ipc.handle("settings:open", (page) => openSettings(page));
  ipc.handle("settings:get", () => settings.get());
  ipc.handle("settings:set", (change) => {
    const before = settings.get();
    const next = settings.set(change);
    if (next.textSize !== before.textSize) applyTextSize();
    if (next.appearance !== before.appearance) nativeTheme.themeSource = next.appearance;
    // The agent's instructions say how it writes to the maker: idle agents start again with the new style.
    if (next.replyStyle !== before.replyStyle) agent.instructionsChanged();
    // The models follow the order of the accounts (Q802).
    if (next.accountOrder.join() !== before.accountOrder.join()) ipc.emit("agent:status", agent.status());
    ipc.emit("settings:changed", next);
    return next;
  });
  ipc.handle("tour:page", (tour) => preview.setTour(tour));
  ipc.handle("tour:seen", (how) => {
    stats.track(how === "finished" ? "tour_finished" : "tour_skipped");
    ipc.emit("settings:changed", settings.set({ tourSeen: true }));
  });
  ipc.handle("welcome:seen", () => {
    if (!settings.get().welcomeSeen) ipc.emit("settings:changed", settings.set({ welcomeSeen: true }));
  });
  ipc.handle("settings:reveal-projects", () => {
    mkdirSync(env.projectsDir, { recursive: true });
    if (!env.background) void shell.openPath(env.projectsDir);
  });
  // The app's own updates (Q367, Q378), from the editor's GitHub releases. On Linux the system updates Spaka (Q815),
  // where electron-updater would ask for an administrator's password: the app only sees that it was, which asks
  // nothing of the network, so a check in the background sees it too.
  const bySystem = process.platform === "linux";
  const updates = new Updates({
    updater: bySystem
      ? systemUpdater({
          version: app.getVersion(),
          restart: () => {
            app.once("quit", () => openOnceEnded());
            app.quit();
          },
        })
      : electronUpdater.autoUpdater,
    enabled:
      app.isPackaged &&
      process.env.SPAKA_UPDATES !== "0" &&
      (bySystem ? process.execPath === INSTALLED : !env.background),
    ...(bySystem ? { every: LOOK_EVERY_MS } : {}),
    emit: (state) => ipc.emit("app:update", state),
    log: (message) => console.warn(message),
  });
  updates.start();
  ipc.handle("app:update-state", () => updates.state());
  ipc.handle("app:restart-to-update", () => updates.restart());
  ipc.handle("app:open-link", (url) => {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) throw new Error("Only a web address can be opened.");
    if (!env.background) void shell.openExternal(url);
  });
  ipc.handle("sandbox:state", () => sandboxState());
  ipc.handle("sandbox:check", async () => {
    if (refused) {
      ipc.emit("sandbox:changed", { state: "checking", ...(sandboxFailure ? { failed: sandboxFailure } : {}) });
      ipc.emit("sandbox:changed", sandboxState());
    } else await linux?.confine.check(true).catch(() => {});
    return sandboxState();
  });
  // Asked by Settings › Accounts alone: a locked keyring may ask the maker to unlock it (Q820).
  ipc.handle("app:keyring", () => vault.keyring());
  ipc.handle("app:info", () => ({
    version: app.getVersion(),
    sendsStatistics: app.isPackaged && !!APTABASE_KEY,
    platform: process.platform,
    background: env.background,
    projectsDir: env.projectsDir,
    versions: {
      electron: process.versions.electron,
      chromium: process.versions.chrome,
      node: process.versions.node,
    },
  }));
  ipc.on("app:ready", () => console.log("[spaka] interface ready"));
  ipc.handle("projects:reveal", () => {
    if (!env.background && current && existsSync(current.path)) shell.showItemInFolder(current.path);
  });
  ipc.handle("projects:list", () => projects.list());
  ipc.handle("projects:create", (name) => opened(projects.create(name)));
  ipc.handle("projects:open", (id) => opened(projects.open(id)));
  ipc.handle("projects:current", () => current ?? null);
  const rename = (id: string, name: string) => {
    const clean = name.trim().slice(0, 120);
    if (!clean) return;
    const project = projects.update(id, { name: clean });
    if (current?.id === id) changed({ ...current, name: project.name });
    ipc.emit("projects:changed", projects.list());
  };
  ipc.handle("projects:rename", rename);
  /**
   * A website just created takes the name a small model gives it (Q407), in
   * place of the one from the first sentence, unless the maker renamed it
   * meanwhile (Q408). Its folder keeps its name.
   */
  const nameLater = async (project: ProjectInfo, description: string) => {
    const offered = namingOffered(agent.status().models);
    const model = namingModelFor(settings.get().namingModel, project.model, offered);
    if (!model) return;
    const name = await agent.nameWebsite(model, description);
    const now = projects.list().find((p) => p.id === project.id);
    if (name && now && now.name === project.name && name !== now.name) rename(project.id, name);
  };
  ipc.handle("projects:close", () => {
    syncer?.close();
    syncer = undefined;
    editor.leaveRecord();
    current = undefined;
    watchSkills(undefined);
    tap = undefined;
    history = undefined;
    agent.open(undefined);
    preview.close();
    commentsChanged([]);
    ipc.emit("project:opened", null);
  });
  /** A folder as the maker reads it: Documents › Spaka, from their home. */
  const shownFolder = (path: string) => {
    const inHome = relative(homedir(), path);
    return (inHome && !inHome.startsWith("..") ? inHome : path).split(sep).filter(Boolean).join(" › ");
  };
  // Opening from a git repository (Q730, Q731): into the projects folder, under the website's name.
  ipc.handle("git-sync:opening", () => {
    const git = gitSync.found();
    const account = github.state();
    return {
      ...(git ? { git: git.version } : {}),
      ...(account.status === "connected" ? { github: account.login } : {}),
      folder: shownFolder(env.projectsDir),
    };
  });
  ipc.handle("git-sync:open", (request) => {
    if (!request.url.trim()) throw new Error(t.site.gitSync.errors.address);
    if (request.github && !/^https:\/\/github\.com\//i.test(request.url.trim()))
      throw new Error(t.site.gitSync.errors.githubOnly);
    return gitSyncWords(request, async () => {
      const { path } = await gitSync.clone(request, ({ id, name }) => {
        const known = projects.list().find((p) => p.id === id);
        if (known) throw new GitSyncError("here", known.path);
        // The website's name, without what a folder's name can't hold.
        const base =
          [...name]
            .filter((c) => c >= " " && !'\\/:*?"<>|'.includes(c))
            .join("")
            .trim() || "Website";
        let folder = join(env.projectsDir, base);
        for (let i = 2; existsSync(folder); i++) folder = join(env.projectsDir, `${base} ${i}`);
        return folder;
      });
      return opened(projects.openFolder(path));
    });
  });
  ipc.handle("projects:choose-folder", async () => {
    if (env.background) return null;
    const answer = await dialog.showOpenDialog(dialogParent(), {
      title: "Open the folder of a website or app",
      properties: ["openDirectory", "createDirectory"],
    });
    const folder = answer.filePaths[0];
    return answer.canceled || !folder ? null : opened(projects.openFolder(folder));
  });
  ipc.handle("preview:navigate", (route) => preview.navigate(route, true));
  ipc.handle("preview:reload", () => preview.reload());
  ipc.handle("preview:snapshot", () => preview.snapshot());
  // As the interface does once the dialog is drawn (preview:bounds and preview:grid with null), but before it is.
  ipc.handle("preview:cover", () => {
    preview.setBounds(null);
    preview.setGrid(null);
    peek.setArea(null);
  });
  // The interface measures in its own pixels, drawn larger or smaller by the text size.
  const scaled = <R extends Rect | null>(r: R): R => {
    const zoom = win.webContents.getZoomFactor();
    return (r && {
      x: Math.round(r.x * zoom),
      y: Math.round(r.y * zoom),
      width: Math.round(r.width * zoom),
      height: Math.round(r.height * zoom),
    }) as R;
  };
  // The window is never narrower than the interface needs for the preview's bar to show whole
  // (the projects' list open or not); wider when it already is, within its screen.
  ipc.on("window:min-width", (width) => {
    const area = displays.getDisplayMatching(win.getBounds()).workArea;
    const min = Math.min(area.width, Math.max(960, Math.ceil(width * win.webContents.getZoomFactor())));
    if (win.getMinimumSize()[0] === min) return;
    win.setMinimumSize(min, 600);
    const bounds = win.getBounds();
    if (bounds.width < min && !win.isFullScreen() && !win.isMaximized())
      win.setBounds({ ...bounds, width: min, x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - min)) });
  });
  ipc.on("preview:bounds", (rect, device, area, parked) => {
    // The device's scale and corners are in the interface's pixels too: at a larger text size, the page
    // would otherwise be drawn smaller than its view, a band left empty beside it.
    const zoom = win.webContents.getZoomFactor();
    const view = device && { ...device, scale: device.scale * zoom, radius: device.radius * zoom };
    preview.setBounds(scaled(rect), view, parked);
    if (rect && !parked) ipc.emit("preview:placed");
    // Over the preview's column, the "All pages" view's included, where the page itself is parked.
    peek.setArea(scaled(rect && (area ?? rect)));
  });
  ipc.handle("templates:list", () => templates.list());
  ipc.handle("templates:picture", (id, which) => templates.picture(id, which === "hover" ? "hover" : "cover"));
  // A template shown large: the pictures of its pages, which its .zip holds,
  // downloaded first if it has to be (Q247, Q541, Q545); the panel says why it cannot be shown.
  ipc.handle("templates:pages", async (id) => {
    try {
      return { pages: shownPages(await templates.dir(String(id))) };
    } catch (error) {
      return { problem: error instanceof Error ? error.message : String(error) };
    }
  });
  ipc.handle("templates:page-picture", async (id, page, device) => {
    try {
      return pagePicture(await templates.dir(String(id)), String(page), device === "phone" ? "phone" : "desktop");
    } catch {
      return null;
    }
  });
  ipc.handle("templates:import", async () => {
    // Checks name the folder to import instead of a dialog, which would take the focus.
    if (env.background) return checks.importPath ? templates.read(checks.importPath) : null;
    const answer = await dialog.showOpenDialog(dialogParent(), {
      title: t.start.importTitle,
      properties: ["openFile", "openDirectory"],
      filters: [{ name: "Template", extensions: ["zip"] }],
    });
    const path = answer.filePaths[0];
    return answer.canceled || !path ? null : templates.read(path);
  });
  ipc.handle("templates:accept-import", (token) => templates.accept(token));
  // A thumbnail's right-click menu (Q136). Duplicating and deleting are edits by hand:
  // a version each, told to the agent at its next message, waiting while it works.
  const pageItems = (route: string): Electron.MenuItemConstructorOptions[] => {
    const project = current;
    const file = preview.state().routes.find((r) => r.route === route)?.file;
    if (!project || !file) return [];
    const m = t.preview.pageMenu;
    const busy = agentBusy(project.id);
    const edit = (fn: () => unknown) => {
      try {
        fn();
      } catch (error) {
        if (!(error instanceof EditRefused)) throw error;
        void dialog.showMessageBox(win, { type: "info", message: error.message });
      }
    };
    // A record's page: its menu's Duplicate and Delete act on the record (Q164).
    const page = preview.state().routes.find((r) => r.route === route);
    if (page?.generated) return [];
    const record = page?.record && recordFile(page.record.datasource, page.record.id);
    const shown = record ?? file;
    return [
      {
        label: m.open,
        click: () => void preview.openPage(route),
      },
      { type: "separator" },
      {
        label: m.duplicate,
        enabled: !busy,
        click: () => edit(() => (record ? editor.duplicateRecord(record) : editor.duplicatePage(file))),
      },
      {
        label: m.delete,
        enabled: !busy && route !== "/",
        click: () =>
          edit(() => {
            if (record) editor.deleteRecord(record);
            else editor.deletePage(file, route === "/");
            ipc.emit("preview:page-deleted", { route, name: page?.title });
          }),
      },
      { type: "separator" },
      {
        label: m.ask,
        click: () => {
          win.webContents.focus();
          ipc.emit("conversation:prefill", t.preview.askAbout(route));
        },
      },
      { type: "separator" },
      {
        label: m.browser,
        click: () => {
          if (!env.background) void shell.openExternal(new URL(route, preview.origin).toString());
        },
      },
      {
        label: m.finder,
        click: () => {
          if (!env.background) shell.showItemInFolder(join(project.path, shown));
        },
      },
    ];
  };
  const pageMenu = (route: string) => {
    const items = pageItems(route);
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  };
  ipc.on("preview:grid", (cells, screen) => {
    // The preview's own size (Q142, being tried) is in the interface's pixels, as the page view's is.
    const size = screen?.panel ? scaled({ x: 0, y: 0, width: screen.width, height: screen.height }) : undefined;
    const laidOut = screen && {
      width: size?.width ?? screen.width,
      height: size?.height ?? screen.height,
      mobile: screen.mobile,
    };
    preview.setGrid(cells?.map((c) => ({ ...c, rect: scaled(c.rect) })) ?? null, laidOut);
  });

  /** The agent works on a project and does not wait for the maker: editing by hand waits (Q91, Q294). */
  function agentBusy(projectId: string) {
    return agent.isWorking(projectId) && !agent.waitingFor(projectId);
  }
  ipc.handle("conversation:get", () => (current ? agent.held(current.id) : null));
  ipc.handle("conversation:send", async (text, settings) => {
    const message = text.trim();
    if (!message) return;
    // Before a new website is made or a waiting agent answered.
    withSandbox();
    // While the agent waits, what the maker types answers it (Q284).
    const waiting = current && agent.waitingFor(current.id);
    // A secret is given in its card only: words typed meanwhile, which may hold it, stay in the box (Q559).
    if (current && waiting && "purpose" in waiting) throw new Error(t.secrets.giveInCard);
    if (current && waiting) {
      editor.leaveRecord();
      const note = notesFor(current.id).take();
      if (!isPlan(waiting)) agent.answer(current.id, waiting.id, { kind: "words", text: message }, note);
      // The maker's changes to the plan (Q290).
      else agent.settlePlan(current.id, waiting.id, { changes: message }, note);
      return;
    }
    // The agent hears of the record the maker was writing with this message (Q162).
    editor.leaveRecord();
    // A first message without a project creates one (decisions: built at once
    // from it, with the model and effort the maker picked beforehand).
    let project = current;
    if (!project) {
      // The template it starts from, if the maker chose one (Q245), downloaded
      // first if it has to be (Q247): copied into it, then adapted by the agent (Q246).
      let dir: string | undefined;
      try {
        dir = typeof settings?.template === "string" ? await templates.dir(settings.template) : undefined;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
      const created = projects.create(projectNameFrom(message));
      const model = typeof settings?.model === "string" ? settings.model : created.model;
      const effort = isEffort(settings?.effort) ? settings.effort : created.effort;
      // Created in plan mode, the agent plans before it builds (Q286); never from a template,
      // whose card of pages and adaptation stand for the plan (Q312).
      const mode = settings?.mode === "plan" && !dir ? ("plan" as const) : undefined;
      const copied = dir ? copyTemplate(dir, created.path) : undefined;
      // The template's packages installed before the website opens (packages plan, slice 4): its
      // pages load with them, and the agent finds them. The start screen says it is sending meanwhile.
      if (copied && existsSync(join(created.path, "package.json"))) await syncPackages(created);
      const manifest = copied?.manifest;
      const template = manifest && { id: manifest.id, version: manifest.version };
      stats.track("site_created", { template: manifest?.id ?? "none" });
      project = await opened(
        projects.update(created.id, { model, effort, ...(template ? { template } : {}), ...(mode ? { mode } : {}) }),
      );
      void nameLater(project, message);
      if (copied) {
        emitAdaptation(project.id);
        const steps = readAdaptation(project.path)?.steps ?? [];
        sendMessage(project, message, adaptMessage(copied.manifest, message, copied.guide, steps));
        return;
      }
    }
    // During an adaptation, the agent hears which page the maker is looking at (Q303).
    const adaptation = readAdaptation(project.path);
    sendMessage(
      project,
      message,
      adaptation ? `${reviewNote(adaptation, removalsOf(project.path, adaptation))}\n\n${message}` : message,
    );
  });
  /** A message to the agent: `shown` in the conversation, `forAgent` what the agent receives. */
  function sendMessage(project: ProjectInfo, shown: string, forAgent: string) {
    withSandbox();
    // What the maker changed by hand since the last version is kept apart.
    if (history?.projectId === project.id) {
      history.store.snapshot(history.store.list().length ? "outside" : "start", "");
      history.lastMessage = shown;
      history.title = undefined;
    }
    // After a return to an earlier version, or edits by hand, the agent is told before the message.
    const note = notesFor(project.id).take();
    preview.startFollowing();
    agent.send(project, shown, note ? `${note}\n\n${forAgent}` : forAgent);
    stats.track("message_sent", { provider: accountOf(project.model) });
  }
  ipc.handle("conversation:stop", () => current && agent.stop(current.id));
  ipc.handle("conversation:answer", (cardId, answer) => {
    if (!current) return;
    withSandbox();
    editor.leaveRecord();
    agent.answer(current.id, cardId, answer, notesFor(current.id).take());
  });
  ipc.handle("agent:waiting", () => agent.waiting());
  ipc.handle("conversation:approve-plan", (cardId) => {
    if (!current) return;
    withSandbox();
    editor.leaveRecord();
    agent.settlePlan(current.id, cardId, { approved: true }, notesFor(current.id).take());
  });
  ipc.handle("conversation:start-over", () => current && agent.startOver(current));
  // The adaptation's list and its Continue button (Q303, Q307, Q313).
  ipc.handle("adaptation:get", () => (current ? adaptationView(readAdaptation(current.path)) : null));
  ipc.handle("adaptation:continue", () => {
    const project = current;
    if (!project) return;
    if (agent.isWorking(project.id)) return t.adaptation.busy;
    // Said in the bar, as busy is, before the adaptation's state moves on.
    if (sandboxFailure) return new SandboxRefused(sandboxFailure.words).message;
    const root = project.path;
    const state = readAdaptation(root);
    if (!state) return;
    editor.leaveRecord();
    if (!state.chosen) {
      sendMessage(
        project,
        t.adaptation.choosePages,
        "Show the maker the card of pages with choose_pages, as the first message said, then go on with the home page.",
      );
      return;
    }
    const interrupted = state.steps.some((s) => s.status === "doing");
    const step = continueAdaptation(root);
    const now = readAdaptation(root);
    const removals = now ? removalsOf(root, now) : [];
    if (!step || !now) {
      if (!removals.length) {
        finishAdaptation(root);
        agent.notice(project.id, t.adaptation.finished);
        emitAdaptation(project.id, true);
        maybeTour(project.id, { done: false, adapting: true, adaptationFinished: true });
        return;
      }
      emitAdaptation(project.id);
      sendMessage(project, t.adaptation.removeShown, removalMessage(removals, adaptationGuide(root)));
      return;
    }
    emitAdaptation(project.id);
    sendMessage(
      project,
      t.adaptation.continueTo(step.name),
      stepMessage(now, step, adaptationGuide(root), { again: interrupted, removals }),
    );
  });
  ipc.handle("adaptation:pick", (route) => {
    if (!current || agent.isWorking(current.id)) return current ? adaptationView(readAdaptation(current.path)) : null;
    const state = adaptationView(pickNext(current.path, route));
    emitAdaptation(current.id);
    return state;
  });
  ipc.handle("adaptation:remove", (route) => {
    if (!current || agent.isWorking(current.id)) return current ? adaptationView(readAdaptation(current.path)) : null;
    const state = adaptationView(removeStep(current.path, route));
    emitAdaptation(current.id);
    return state;
  });
  ipc.handle("adaptation:picture", async (route) => {
    if (!current) return null;
    // A page type with a page per record shows its first record's page.
    const routes = preview.runtime?.routes() ?? [];
    const shown =
      routes.find((r) => r.route === route && !r.generated)?.route ??
      routes.find((r) => r.record && r.route.startsWith(`${route}/`))?.route;
    if (!shown) return null;
    return thumbnails.page(shown).catch(() => null);
  });
  /** What a bundle is built from, of what the history keeps: no test records (Q172). */
  const publishedFiles = (files: Record<string, string>) =>
    Object.fromEntries(Object.entries(files).filter(([path]) => isPublished(path)));
  // How the website was last published on this machine (publish.json): the way chosen, each way's folder.
  const publishState = (): PublishState => (current ? readPublishState(projects.dataFor(current.id)) : { folders: {} });
  ipc.handle("export:last", (builder) => publishState().folders[builder] ?? null);
  ipc.handle("export:choices", async () => {
    if (!current) throw new Error("No project is open.");
    const last = publishState().way;
    return { ...(await publishChoices(current.path, current.name)), ...(last ? { last } : {}) };
  });
  ipc.handle("projects:set-form-service", (datasource, url) => {
    if (!current) throw new Error("No project is open.");
    const clean = url.trim();
    if (clean && !/^https?:\/\/[^\s]+$/i.test(clean)) throw new Error("This is not a web address.");
    const services = { ...(readProjectFile(current.path)?.formServices ?? {}) };
    if (clean) services[datasource] = clean;
    else delete services[datasource];
    return changed(projects.update(current.id, { formServices: services }));
  });
  ipc.handle("export:choose-folder", async () => {
    if (env.background) return null;
    const answer = await dialog.showOpenDialog(dialogParent(), {
      title: "Save your website or app in a folder",
      properties: ["openDirectory", "createDirectory"],
    });
    return answer.canceled ? null : (answer.filePaths[0] ?? null);
  });
  /** Builds the open website with a builder and puts it at a place of a hosting service (ADR 0018). */
  const publishOpen = async (
    builder: string,
    service: HostingService,
    place: (project: ProjectInfo) => Place,
    follow?: { io?: BuildIO; deploy?: DeployIO },
  ) => {
    if (!current) throw new Error("No project is open.");
    if (agent.isWorking(current.id)) throw new Error("The agent is working: export once it is done.");
    const { formServices, basePath } = readProjectFile(current.path) ?? {};
    // The packages' known flaws, said with each export (Q521).
    const flawWarnings = await packages.flaws(current.path).then(exportWarnings, () => [t.packages.exportUnchecked]);
    const exported = current;
    const at = place(exported);
    const serverHost = preview.serverOf(exported.path);
    const dataDir = projects.dataFor(exported.id);
    // The files the bundle is built from, for the changes not online yet (Q591).
    const files = history?.projectId === exported.id ? publishedFiles(history.store.scan()) : undefined;
    const result = await publishProject(current.path, {
      builder,
      service,
      place: at,
      buildDir: join(dataDir, "build"),
      name: current.name,
      packageModules: async (imports) =>
        new Map(
          [...(await packageModules.modules(exported.path, imports))].map(([specifier, made]) => [
            specifier,
            "module" in made ? { code: made.module.code } : made,
          ]),
        ),
      bundleScripts: (entries) => packageModules.scripts(exported.path, entries),
      hostsDir: app.isPackaged ? join(process.resourcesPath, "hosts") : join(here, "../hosts"),
      server: {
        ...(serverHost ? { host: serverHost } : {}),
        bundle: (modules, target) => packageModules.server(exported.path, modules, target),
        // Those the modules read with no value too, which the export leaves for the maker to give; never
        // those the website's plugins keep from its server (Q662); its plugins' settings with them (Q664).
        secrets: {
          ...Object.fromEntries(
            siteSecrets
              .list(exported.id, exported.path, declaredSecrets(exported.path))
              .flatMap((s) => (s.keptBySpaka ? [] : [[s.name, ""]])),
          ),
          // A setting's {domain} is where it is published, the first time too.
          ...sitePlugins.serverValues(exported, at.url ? new URL(at.url).hostname : siteDomain(exported)),
        },
      },
      ...(formServices ? { formServices } : {}),
      ...(basePath ? { basePath } : {}),
      managementToken: () => tokens.ensure(exported.id),
      ...(follow?.io ? { io: follow.io } : {}),
      ...(follow?.deploy ? { deploy: follow.deploy } : {}),
    }).catch((error) => {
      stats.track("error", { type: "export" });
      throw error;
    });
    stats.track("published", {
      way: (service.id === "spaka" || service.id === "github" ? service.id : builder) as (typeof PUBLISH_WAYS)[number],
    });
    const { deployment, ...exportResult } = result;
    const state = readPublishState(dataDir);
    writePublishState(dataDir, {
      ...state,
      way: builder,
      folders: service.id === "folder" ? { ...state.folders, [builder]: result.folder } : state.folders,
      deployment: { ...deployment, way: builder, ...(files ? { files } : {}) },
    });
    return { exported, deployment, result: { ...exportResult, warnings: [...exportResult.warnings, ...flawWarnings] } };
  };
  ipc.handle("export:run", async (folder, builder, host) => {
    const { exported, result } = await publishOpen(builder, folderService, (p) => folderPlace(folder, p.path, p.name));
    // The folder of the hosting service whose steps the maker follows: its update starts from it (Q583).
    if (host) {
      const dataDir = projects.dataFor(exported.id);
      const state = readPublishState(dataDir);
      writePublishState(dataDir, { ...state, hosts: { ...state.hosts, [host]: result.folder } });
    }
    return result;
  });
  ipc.handle("export:host-folder", (host) => {
    const folder = publishState().hosts?.[host];
    return folder && existsSync(folder) ? folder : null;
  });
  // A first export's folder, proposed without asking (Q583): beside the projects, named after the website.
  ipc.handle("export:default-folder", () => {
    if (!current) throw new Error("No project is open.");
    // What a file name cannot hold on macOS or Windows, and the control characters, become spaces.
    const name = [...current.name]
      .map((c) => (c < " " || '\\/:*?"<>|'.includes(c) ? " " : c))
      .join("")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
    return join(env.projectsDir, "Exports", name || "Website");
  });
  // Spaka's own hosting, at <name>.spaka.page (Q571, Q578): its names, and the website put online there.
  const spakaHosting = spakaService({
    session: () => spakaAccount.session(),
    ...(env.hostingApi ? { api: env.hostingApi } : {}),
  });
  ipc.handle("spaka:check-name", (name) => {
    if (typeof name !== "string") throw new Error("No name.");
    return spakaHosting.checkName(name);
  });
  // The website being put online at spaka.page, which Cancel stops (Q582).
  let publishing: AbortController | undefined;
  ipc.handle("spaka:publish", async (name) => {
    if (typeof name !== "string") throw new Error("No name.");
    if (publishing) throw new Error("A website or app is being published already.");
    const projectId = current?.id ?? "";
    const stop = new AbortController();
    publishing = stop;
    const progress = (step: SpakaPublishStep, done: number, total: number) =>
      ipc.emit("spaka:progress", { projectId, step, done, total });
    try {
      const { exported, deployment, result } = await publishOpen("cloudflare", spakaHosting, () => spakaPlace(name), {
        io: { signal: stop.signal, onProgress: progress },
        deploy: {
          signal: stop.signal,
          onProgress: (done, total) => progress(done === total ? "switch" : "upload", done, total),
        },
      });
      // The site's address, for the Content tab to read what visitors send with no setting (Q183).
      if (deployment.place.url) changed(projects.update(exported.id, { siteUrl: deployment.place.url }));
      return { ...result, url: deployment.place.url ?? "" };
    } finally {
      if (publishing === stop) publishing = undefined;
    }
  });
  ipc.handle("spaka:cancel-publish", () => publishing?.abort(new Error("Publishing was cancelled.")));
  /** The open website's place at spaka.page: the address proposed from its name, and where it is online. */
  ipc.handle("spaka:place", () => {
    if (!current) throw new Error("No project is open.");
    const { deployment } = publishState();
    return {
      suggested: siteSlug(current.name, "my-website"),
      ...(deployment?.place.service === "spaka" && deployment.place.url
        ? { online: { name: deployment.place.id, url: deployment.place.url, at: deployment.at } }
        : {}),
    };
  });
  // GitHub Pages, published by Spaka through the Spaka Publish app (Q584, Q587).
  const githubPages = githubService({ account: github, ...githubWait });
  ipc.handle("github:check-name", (name) => {
    if (typeof name !== "string") throw new Error("No name.");
    return githubPages.checkName(name);
  });
  ipc.handle("github:publish", async (name) => {
    if (typeof name !== "string") throw new Error("No name.");
    if (!current) throw new Error("No project is open.");
    if (publishing) throw new Error("A website or app is being published already.");
    const login = github.login();
    if (!login) throw new Error("Connect your GitHub account.");
    const projectId = current.id;
    const place = githubPlace(login, name);
    // The base path (Q586): filled by the first publishing to a repository, then the maker's to change.
    const earlier = readPublishState(projects.dataFor(projectId)).deployment;
    if (earlier?.place.service !== "github" || earlier.place.id !== place.id) {
      const { basePath } = pagesAddress(login, name);
      changed(projects.update(projectId, { basePath: basePath === "/" ? undefined : basePath }));
    }
    const stop = new AbortController();
    publishing = stop;
    const progress = (step: GitHubPublishStep, done: number, total: number) =>
      ipc.emit("github:progress", { projectId, step, done, total });
    try {
      const { exported, deployment, result } = await publishOpen("static", githubPages, () => place, {
        io: { signal: stop.signal, onProgress: progress },
        deploy: {
          signal: stop.signal,
          onProgress: (done, total) => progress("upload", done, total),
          onStep: () => progress("build", 0, 1),
        },
      });
      if (deployment.place.url) changed(projects.update(exported.id, { siteUrl: deployment.place.url }));
      return { ...result, url: deployment.place.url ?? "" };
    } finally {
      if (publishing === stop) publishing = undefined;
    }
  });
  ipc.handle("github:sites", async () => {
    let sites: GitHubSite[];
    try {
      sites = await githubPages.sites();
    } catch {
      return null;
    }
    // The website on this computer last published to each repository, by its name.
    const published = new Map<string, string>();
    for (const project of projects.list()) {
      const place = readPublishState(projects.dataFor(project.id)).deployment?.place;
      if (place?.service === "github") published.set(place.id.toLowerCase(), project.name);
    }
    return sites.map((site) => {
      const website = published.get(site.id.toLowerCase());
      return website ? { ...site, website } : site;
    });
  });
  // Where the open website is online with one button, and its changes not online yet (Q591).
  ipc.handle("publish:status", () => {
    if (!current) return null;
    const { deployment } = publishState();
    const place = deployment?.place;
    if (!deployment || !place?.url || (place.service !== "spaka" && place.service !== "github")) return null;
    const now = history?.projectId === current.id ? publishedFiles(history.store.scan()) : undefined;
    return {
      service: place.service,
      name: place.service === "github" ? (place.id.split("/")[1] ?? place.id) : place.id,
      url: place.url,
      at: deployment.at,
      changes: deployment.files && now ? pendingChanges(deployment.files, now, preview.state().routes) : null,
    };
  });
  ipc.handle("github:cancel-publish", () => publishing?.abort(new Error("Publishing was cancelled.")));
  ipc.handle("github:place", () => {
    if (!current) throw new Error("No project is open.");
    const { deployment } = publishState();
    const login = github.login();
    return {
      suggested: siteSlug(current.name, "my-website"),
      ...(login ? { login } : {}),
      ...(deployment?.place.service === "github" && deployment.place.url
        ? {
            online: {
              repo: deployment.place.id,
              url: deployment.place.url,
              at: deployment.at,
              repoUrl: github.webUrl(deployment.place.id),
            },
          }
        : {}),
    };
  });
  // The open website's packages, in its settings (Q520), with what visitors download of those made.
  const packagesWithWeights = (project: { id: string; path: string; siteUrl?: string }) => {
    const weights = packageModules.weights(project.path, importsOf(project.path));
    return packages.list(project.path).map((p) =>
      // A plugin's secrets, given or not (Q656), its settings (Q664) and its state when last read (Q663).
      sitePlugins.filled(project, { ...p, ...(weights.has(p.name) ? { weight: weights.get(p.name)! } : {}) }),
    );
  };
  ipc.handle("packages:list", () => (current ? packagesWithWeights(current) : []));
  ipc.handle("outbox:list", () => (current ? outbox.list(current.id) : []));
  ipc.handle("outbox:clear", () => {
    if (!current) return;
    outbox.clear(current.id);
    ipc.emit("outbox:changed", current.id);
  });
  // A plugin's page (Q661): its state read by its setup module, its actions, its settings.
  ipc.handle("plugins:state", (name) => {
    if (!current) throw new Error("No project is open.");
    return sitePlugins.state(current, String(name));
  });
  ipc.handle("plugins:act", async (name, action) => {
    if (!current) throw new Error("No project is open.");
    const project = current;
    const state = await sitePlugins.act(project, String(name), String(action));
    ipc.emit("packages:changed", project.id);
    return state;
  });
  ipc.handle("plugins:set-setting", (name, setting, value) => {
    if (!current) throw new Error("No project is open.");
    const project = current;
    sitePlugins.setSetting(project, String(name), String(setting), String(value ?? ""));
    // The server modules read it from env: their process starts again with it.
    preview.serverChanged();
    ipc.emit("packages:changed", project.id);
    return packagesWithWeights(project);
  });
  ipc.handle("packages:remove", async (name) => {
    if (!current) throw new Error("No project is open.");
    if (agent.isWorking(current.id)) throw new Error(t.editing.busy);
    const project = current;
    const removed = await packages.remove(project.path, name);
    if (!removed.ok) throw new Error(removed.text);
    ipc.emit("packages:changed", project.id);
    return packagesWithWeights(project);
  });
  // The website's secrets (Q558): listed without their values; given, replaced, removed by the maker.
  const secretsChanged = (projectId: string) => {
    ipc.emit("secrets:changed", projectId);
    if (current?.id === projectId) preview.serverChanged();
  };
  // With those the website's plugins need (Q658).
  const secretsOf = (project: { id: string; path: string }) =>
    siteSecrets.list(project.id, project.path, declaredSecrets(project.path));
  ipc.handle("secrets:list", () => (current ? secretsOf(current) : []));
  ipc.handle("secrets:set", (name, value) => {
    if (!current) throw new Error("No project is open.");
    siteSecrets.set(current.id, name, value);
    secretsChanged(current.id);
    return secretsOf(current);
  });
  ipc.handle("secrets:remove", (name) => {
    if (!current) throw new Error("No project is open.");
    siteSecrets.remove(current.id, name);
    secretsChanged(current.id);
    return secretsOf(current);
  });
  ipc.handle("secrets:provide", (cardId, value) => {
    if (!current) throw new Error("No project is open.");
    withSandbox();
    const card = agent.waitingFor(current.id);
    if (!card || card.id !== cardId || !("purpose" in card))
      throw new Error("The agent no longer asks for this secret.");
    siteSecrets.set(current.id, card.name, value, {
      purpose: card.purpose,
      ...(card.where ? { where: card.where } : {}),
    });
    secretsChanged(current.id);
    editor.leaveRecord();
    agent.answer(current.id, cardId, { kind: "secret" }, notesFor(current.id).take());
  });
  ipc.handle("export:reveal", (folder) => {
    if (!env.background && existsSync(folder)) shell.showItemInFolder(folder);
  });
  const hosts = {
    cloudflare: "https://developers.cloudflare.com/pages/get-started/direct-upload/",
    github: "https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site",
    "cloudflare-domain": "https://developers.cloudflare.com/pages/configuration/custom-domains/",
    "github-domain": "https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site",
    "worker-domain": "https://developers.cloudflare.com/workers/configuration/routing/custom-domains/",
  } as const satisfies Record<ExportLink, string>;
  ipc.handle("export:open-host", (host) => {
    const url = hosts[host];
    if (url && !env.background) void shell.openExternal(url);
  });
  ipc.handle("projects:set-site-url", (url) => {
    if (!current) throw new Error("No project is open.");
    const clean = url.trim();
    if (clean && !/^https?:\/\/[^\s]+$/i.test(clean)) throw new Error("This is not a web address.");
    return changed(projects.update(current.id, { siteUrl: clean || undefined }));
  });
  ipc.handle("projects:set-base-path", (path) => {
    if (!current) throw new Error("No project is open.");
    const normal = normalBasePath(path);
    if (!normal) throw new Error("A base path is a path, such as /my-website/: no address, space or question mark.");
    return changed(projects.update(current.id, { basePath: normal === "/" ? undefined : normal }));
  });
  ipc.handle("skills:list", () => skills.list(current?.path));
  ipc.handle("skills:choose-folder", async () => {
    if (env.background) return null;
    const answer = await dialog.showOpenDialog(dialogParent(), {
      title: "Choose a skill's folder (it holds a SKILL.md file)",
      properties: ["openDirectory"],
    });
    return answer.canceled ? null : (answer.filePaths[0] ?? null);
  });
  ipc.handle("skills:add", (origin, folder) => {
    const added = skills.add(origin, folder, current?.path);
    skillsChanged();
    return added;
  });
  ipc.handle("skills:remove", (origin, name) => {
    skills.remove(origin, name, current?.path);
    skillsChanged();
  });
  ipc.handle("connectors:list", () => connectorList());
  ipc.handle("connectors:add", (scope, draft) => {
    connectors.add(scope, draft, current);
    connectorsChanged();
  });
  ipc.handle("connectors:remove", (scope, name) => {
    connectors.remove(scope, name, current);
    connectorsChanged();
  });
  ipc.handle("connectors:set-secrets", (scope, name, values) => {
    connectors.setSecrets(scope, name, values, current);
    connectorsChanged();
  });
  ipc.handle("connectors:approve", (name) => {
    if (!current) throw new Error("No project is open.");
    connectors.approveByName(name, current);
    connectorsChanged();
  });
  ipc.handle("connectors:sign-in", async (name) => {
    if (!current) throw new Error("No project is open.");
    const url = await agent.signInConnector(current.id, name);
    if (url && !env.background) void shell.openExternal(url);
    void followSignIn(name);
    return { url };
  });
  ipc.handle("history:list", () => historyEntries());
  ipc.handle("history:restore", (id) => goBack(id));
  ipc.handle("history:undo", () => goBack(history?.store.undoTarget()?.id));
  ipc.handle("editing:apply", (action) => editor.apply(action));
  const thumbnails = new Thumbnails(join(userData, "gallery-thumbnails"), () => preview.origin);
  ipc.on("tip:show", (tip) => void tips.show(tip));
  ipc.on("tip:hide", () => tips.hide());
  ipc.on("gallery:peek", (id) => {
    if (id && blocks.get(id)) void peek.show(id);
    else peek.hide();
  });
  // Its hidden window must not keep the app open once the maker's window is closed.
  win.on("closed", () => {
    thumbnails.close();
    peek.close();
    preview.grid.close();
    preview.agentView.close();
  });
  ipc.handle("gallery:list", () => blocks.list().map(described));
  ipc.handle("gallery:thumbnail", async (id) => {
    const block = blocks.get(id);
    const theme = preview.runtime?.theme();
    if (!block || theme === undefined) throw new Error("No such block, or no project open.");
    return thumbnails.get(id, await blockShown(block), theme);
  });
  // The Theme tab (Q93): values shown while a gesture lasts, written at its end.
  const themed = (values: Record<string, string>, base?: string, mode: ThemeMode = "light") => {
    const css = writeTheme(preview.runtime?.theme() ?? "", values, mode);
    const all = readTheme(css);
    const ids = [all["--theme-font-heading"], all["--theme-font-body"]]
      .map((v) => fonts.usedBy(v)?.id)
      .filter((id): id is string => !!id);
    return { css: fonts.withFaces(css, [...new Set(ids)], base), ids: [...new Set(ids)] };
  };
  // The "Site's own" palette: the agent's first colours (Q113), then as the maker edits it (Q114), kept on this machine.
  // A site with Light & dark has one for each mode: the dark one from the agent's first dark block (Q566).
  const ownFile = (mode: ThemeMode = "light") =>
    current && join(projects.dataFor(current.id), mode === "dark" ? "own-palette-dark.json" : "own-palette.json");
  const ownPalette = (mode: ThemeMode = "light"): ThemeValues | undefined => {
    const file = ownFile(mode);
    try {
      if (file && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
    } catch {}
    if (mode === "dark") return themeColors(history?.store.firstByAgent("theme.css", hasDarkMode), "dark");
    return themeColors(history?.store.firstByAgent("theme.css"));
  };
  ipc.handle("palettes:list", () => (current ? paletteLibraryFor(current.id).list() : []));
  ipc.handle("palettes:save", (colors, name) => {
    if (!current) throw new Error("No project is open.");
    const surface = lightnessOf(colors["--theme-color-surface"] ?? "");
    return paletteLibraryFor(current.id).save({ name, dark: surface !== undefined && surface < 0.5, colors });
  });
  ipc.handle("palettes:update", (id, colors) =>
    current ? paletteLibraryFor(current.id).update(id, colors) : undefined,
  );
  ipc.handle("palettes:rename", (id, name) => (current ? paletteLibraryFor(current.id).rename(id, name) : undefined));
  // The deleted palette names its website: Undo pressed after the maker opened another one puts nothing there.
  ipc.handle("palettes:delete", (id) => {
    const gone = current && paletteLibraryFor(current.id).remove(id);
    return gone && current ? { ...gone, project: current.id } : undefined;
  });
  ipc.handle("palettes:restore", (deleted) =>
    current && deleted.project === current.id
      ? paletteLibraryFor(current.id).restore(deleted.palette, deleted.at)
      : undefined,
  );
  ipc.handle("theme:get", (mode) => {
    const theme = preview.runtime?.theme() ?? "";
    return {
      values: readTheme(theme, mode) as Record<string, string>,
      fonts: fonts.list(),
      own: ownPalette(mode) as Record<string, string> | undefined,
      lightAndDark: hasDarkMode(theme),
      kit: current ? readSiteField(current.path).kit : "daisyui",
      states: STATUS_COLORS.filter(([n]) => !n.endsWith("-content")).map(([n, color]) => ({
        name: n.replace("--color-", ""),
        color,
      })),
    };
  });
  ipc.handle("theme:show", (values, mode) => preview.showTheme(themed(values, "/__spaka/fonts", mode).css));
  ipc.handle("theme:apply", (values, own, mode) => {
    const { css, ids } = themed(values, undefined, mode);
    const change = editor.writeTheme(css, fonts.files(ids));
    const file = ownFile(mode);
    const colors = themeColors(css, mode);
    if (own && file && colors) {
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, JSON.stringify({ ...ownPalette(mode), ...colors }));
    }
    return change;
  });
  ipc.handle("theme:show-mode", (mode) => preview.showMode(mode));
  // The Content tab (Q148, Q162-Q166): datasources read from the disk, records written by the editor.
  const contentSource = () => {
    if (!current) throw new Error("No project is open.");
    return new Datasources(diskSource(current.path), {
      testRecords: diskSource(join(current.path, TEST_RECORDS_DIR), current.path),
    });
  };
  const isCollected = (datasource: string) => !!contentSource().definition(datasource).definition?.collected;
  const routeOfRecord = (file: string) => preview.runtime?.routeOf(file) ?? undefined;
  const contentRecordFile = (datasource: string, id: string) => {
    if (!/^[a-z0-9][\w-]*$/i.test(datasource) || !/^[a-z0-9][\w-]*$/i.test(id)) throw new Error("No such record.");
    // A collected datasource's records in the Content tab are the preview's test records (Q172, Q185).
    return isCollected(datasource) ? testRecordFile(datasource, id) : recordFile(datasource, id);
  };
  /** A collected datasource's test records, those waiting for review and those that do not read included. */
  const testRecordSummaries = (name: string, data: Datasources): ContentRecordSummary[] => {
    if (!current) return [];
    const { definition } = data.definition(name);
    const dir = join(current.path, TEST_RECORDS_DIR, name);
    const problems = new Map(data.get(name).problems.map((p) => [p.id, p]));
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^[a-z0-9][\w-]*\.md$/i.test(f)) : [];
    return files
      .map((f): ContentRecordSummary => {
        const id = f.slice(0, -3);
        const { values } = readRecordFile(readFileSync(join(dir, f), "utf8"));
        const title = values[titleField(definition)];
        const problem = problems.get(id);
        return {
          id,
          file: testRecordFile(name, id),
          title: typeof title === "string" && title.trim() ? title.trim() : id,
          problems: problem?.problems ?? [],
          skipped: problem?.skipped ?? false,
          test: true,
          ...(values.status === "pending" ? { pending: true } : {}),
          submitted:
            values.submitted instanceof Date
              ? values.submitted.toISOString()
              : typeof values.submitted === "string"
                ? values.submitted
                : "",
        };
      })
      .sort((a, b) => (b.submitted ?? "").localeCompare(a.submitted ?? ""));
  };
  ipc.handle("content:list", async () => {
    if (!current) return [];
    const data = contentSource();
    const use = await datasourceUse();
    return data.names().map((name): ContentDatasource => ({ ...contentDatasource(name, data), ...use(name) }));
  });
  /**
   * Which pages show each datasource (Q210, Q211), each page rendered once;
   * a section list is one named after a page (home-faq), listed under it.
   */
  const datasourceUse = async () => {
    const runtime = preview.runtime;
    const shownBy = new Map<string, Set<string>>();
    const pages = new Map<string, string>();
    for (const route of runtime?.routes() ?? []) {
      if (route.record || pages.has(route.file)) continue;
      pages.set(route.file, route.route);
    }
    for (const [file, route] of pages)
      for (const name of (await runtime?.renderPage(file, route))?.datasources ?? [])
        shownBy.set(name, new Set([...(shownBy.get(name) ?? []), route]));
    const byKey = [...pages].map(([file, route]) => ({ file, route, key: pageKey(file) }));
    return (name: string): Pick<ContentDatasource, "usedBy" | "section"> => {
      const page = byKey.filter((p) => name.startsWith(`${p.key}-`)).sort((a, b) => b.key.length - a.key.length)[0];
      return {
        usedBy: [...(shownBy.get(name) ?? [])],
        ...(page && name !== NAVIGATION ? { section: { page: page.file, route: page.route } } : {}),
      };
    };
  };
  ipc.handle("content:delete-datasource", async (name) => {
    const use = (await datasourceUse())(name);
    if (!use.section || use.usedBy.length) throw new Error("Only a section list no page shows can be deleted.");
    const label = contentSource().definition(name).definition?.label ?? titleOf(name);
    return editor.deleteDatasource(name, label);
  });
  const contentDatasource = (name: string, data: Datasources): Omit<ContentDatasource, "usedBy" | "section"> => {
    const { definition, problem } = data.definition(name);
    if (definition?.collected)
      return {
        name,
        label: definition.label,
        fields: definition.fields,
        ...(definition.body ? { body: definition.body } : {}),
        records: testRecordSummaries(name, data),
        ...(problem ? { problem } : {}),
        collected: true,
        ...(definition.review ? { review: true } : {}),
      };
    const ds = data.get(name);
    // A record's thumbnail: its first image field, or else the first image of its first list of images.
    const image = (
      definition?.fields.find((f) => f.kind === "image") ?? definition?.fields.find((f) => f.kind === "images")
    )?.name;
    const problems = new Map(ds.problems.map((p) => [p.id, p]));
    const records = ds.records.map((record): ContentRecordSummary => {
      const file = recordFile(name, record.id);
      const value = image ? record[image] : undefined;
      const picture = Array.isArray(value) ? value[0] : value;
      return {
        id: record.id,
        file,
        title: recordTitle(record, definition),
        ...(typeof picture === "string" && picture ? { image: picture } : {}),
        problems: problems.get(record.id)?.problems ?? [],
        skipped: false,
        ...(routeOfRecord(file) ? { route: routeOfRecord(file) } : {}),
      };
    });
    for (const p of ds.problems)
      if (p.skipped) records.push({ id: p.id, file: p.file, title: p.id, problems: p.problems, skipped: true });
    return {
      name,
      label: definition?.label ?? titleOf(name),
      fields: definition?.fields ?? [],
      ...(definition?.body ? { body: definition.body } : {}),
      ...(definition?.sort ? { sort: definition.sort } : {}),
      records,
      ...(problem ? { problem } : {}),
    };
  };
  ipc.handle("content:record", (datasource, id) => {
    if (!current) throw new Error("No project is open.");
    const file = contentRecordFile(datasource, id);
    const text = readFileSync(join(current.path, file), "utf8");
    const read = readRecordFile(text);
    const problems =
      contentSource()
        .get(datasource)
        .problems.find((p) => p.id === id)?.problems ?? [];
    return {
      id,
      file,
      values: read.values,
      body: read.body,
      ...(read.error ? { error: read.error } : {}),
      problems,
      ...(routeOfRecord(file) ? { route: routeOfRecord(file) } : {}),
    } satisfies ContentRecord;
  });
  ipc.handle("content:set-value", (datasource, id, field, value) => {
    const body = contentSource().definition(datasource).definition?.body;
    editor.setRecordValue(contentRecordFile(datasource, id), field, value, field === body);
  });
  ipc.handle("content:add", (datasource, values) => ({ id: editor.addRecord(datasource, values).id }));
  ipc.handle("content:leave", () => {
    editor.leaveRecord();
  });
  ipc.handle("content:duplicate", (datasource, id) => {
    const copy = editor.duplicateRecord(contentRecordFile(datasource, id));
    return { id: recordOf(copy.file)!.id };
  });
  ipc.handle("content:delete", (datasource, id) => {
    editor.deleteRecord(contentRecordFile(datasource, id));
  });
  ipc.handle("content:reorder", (datasource, ids) => {
    editor.reorderRecords(datasource, ids);
  });
  ipc.handle("content:rename", (datasource, id, to) => {
    const renamed = editor.renameRecord(contentRecordFile(datasource, id), to);
    return { id: recordOf(renamed.file)!.id };
  });
  // The records the published site collected (Q177, Q184): read when the maker opens the datasource.
  const site = () => {
    if (!current) throw new Error("No project is open.");
    return { url: current.siteUrl, token: tokens.get(current.id) };
  };
  const collectedName = (datasource: string) => {
    if (!/^[a-z0-9][\w-]*$/i.test(datasource) || !isCollected(datasource)) throw new Error("No such datasource.");
    return datasource;
  };
  ipc.handle("content:published", async (datasource) => {
    const { url, token } = site();
    try {
      return { records: await publishedRecords(url, token, collectedName(datasource)) };
    } catch (error) {
      if (error instanceof SiteUnavailable) return { error: error.message, reason: error.reason };
      throw error;
    }
  });
  ipc.handle("content:approve", async (datasource, id) => {
    const { url, token } = site();
    await callSite(url, token, `records/${collectedName(datasource)}/${encodeURIComponent(id)}/approve`, "POST");
  });
  ipc.handle("content:delete-published", async (datasource, id) => {
    const { url, token } = site();
    await callSite(url, token, `records/${collectedName(datasource)}/${encodeURIComponent(id)}`, "DELETE");
  });
  ipc.handle("content:set-published", async (datasource, id, fields) => {
    const { url, token } = site();
    await callSite(url, token, `records/${collectedName(datasource)}/${encodeURIComponent(id)}`, "PATCH", { fields });
  });
  ipc.handle("content:csv", async (datasource) => {
    const { url, token } = site();
    const name = collectedName(datasource);
    const { definition } = contentSource().definition(name);
    const fields = definition?.fields.map((f) => f.name) ?? [];
    // What the list shows (Q190): the published records when the site answers, and the test records.
    const published = url && token ? await publishedRecords(url, token, name).catch(() => []) : [];
    const dir = join(current!.path, TEST_RECORDS_DIR, name);
    const tests: CsvRecord[] = (
      existsSync(dir) ? readdirSync(dir).filter((f) => /^[a-z0-9][\w-]*\.md$/i.test(f)) : []
    ).map((f) => {
      const { values, body } = readRecordFile(readFileSync(join(dir, f), "utf8"));
      const { submitted, status: _status, ...rest } = values;
      return {
        id: f.slice(0, -3),
        submitted: submitted instanceof Date ? submitted.toISOString() : String(submitted ?? ""),
        status: "test",
        // A maker's field the record does not have holds its default, as the site shows it (Q650).
        fields: withDefaults(definition?.body ? { ...rest, [definition.body]: body.trim() } : rest, definition),
      };
    });
    const rows = [...published, ...tests].sort((a, b) => b.submitted.localeCompare(a.submitted));
    const csv = recordsCsv(fields, rows);
    const fileName = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
    // A check saves beside the website's own data instead of asking where.
    let target: string | undefined;
    if (env.background) target = join(projects.dataFor(current!.id), fileName);
    else {
      const answer = await dialog.showSaveDialog(dialogParent(), {
        title: "Save the records as CSV",
        defaultPath: join(app.getPath("downloads"), fileName),
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (answer.canceled || !answer.filePath) return null;
      target = answer.filePath;
    }
    writeFileSync(target, csv);
    return target;
  });
  ipc.handle("site:check", async () => {
    const { url, token } = site();
    try {
      await callSite(url, token, "ping");
      return { ok: true } as const;
    } catch (error) {
      if (error instanceof SiteUnavailable) return { ok: false, reason: error.reason, message: error.message } as const;
      throw error;
    }
  });
  ipc.handle("site:token", () => tokens.ensure(site() && current!.id));
  ipc.handle("site:new-token", () => tokens.create(site() && current!.id));
  // The preview's database, from the website's settings (Q652).
  ipc.handle("site:has-database", () => preview.hasDatabase());
  ipc.handle("site:reset-database", async () => (await preview.resetDatabase()) ?? []);
  // The open website kept in step with a git repository of the maker's (Q720-Q731, Q736).
  const syncing = () => {
    if (!current) throw new Error("No project is open.");
    return current;
  };
  const gitSyncState = (): GitSyncState => {
    const settings = gitSync.settings(syncing().id);
    if (settings)
      return {
        connected: true,
        url: settings.url,
        branch: settings.branch,
        engine: settings.engine,
        ...(settings.lastSynced ? { lastSynced: new Date(settings.lastSynced).toISOString() } : {}),
      };
    const account = github.state();
    const found = gitSync.found();
    return {
      connected: false,
      ...(found ? { git: found.version } : {}),
      ...(account.status === "connected" ? { github: account.login } : {}),
    };
  };
  /** A Git sync's refusal, in the app's words; the repository's own words when it gave some. */
  const gitSyncWords = async <T>(request: GitSyncRequest, work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof GitSyncError)) throw error;
      const e = t.site.gitSync.errors;
      const words: Partial<Record<GitSyncError["kind"], string>> = {
        "not-empty": e.notEmpty,
        "other-project": e.otherProject,
        "not-found": e.unreachable,
        unreachable: e.unreachable,
        refused: gitSync.found() ? e.refusedGit : request.github ? e.refusedGitHub : e.refusedToken,
        "ssh-without-git": e.sshWithoutGit,
        identity: e.identity,
        rejected: e.rejected(error.message),
        connected: e.connected,
        "no-project": e.noProject,
        here: e.here(shownFolder(error.message)),
      };
      throw new Error(words[error.kind] ?? error.message);
    }
  };
  ipc.handle("git-sync:state", () => gitSyncState());
  ipc.handle("git-sync:check", (request) => {
    if (!request.url.trim()) throw new Error(t.site.gitSync.errors.address);
    if (request.github && !/^https:\/\/github\.com\//i.test(request.url.trim()))
      throw new Error(t.site.gitSync.errors.githubOnly);
    return gitSyncWords(request, () => gitSync.check(syncing(), request));
  });
  ipc.handle("git-sync:connect", (request) => {
    if (request.github && !/^https:\/\/github\.com\//i.test(request.url.trim()))
      throw new Error(t.site.gitSync.errors.githubOnly);
    return gitSyncWords(request, async () => {
      const outcome = await gitSync.connect(syncing(), request);
      if (current) startSync(current);
      return outcome;
    });
  });
  ipc.handle("git-sync:status", () => syncer?.status() ?? null);
  ipc.handle("git-sync:sync", async () => {
    await syncer?.sync(true);
    return syncer?.status() ?? null;
  });
  ipc.handle("git-sync:dismiss", () => syncer?.dismiss());
  ipc.handle("git-sync:branches", () => {
    const settings = gitSync.settings(syncing().id);
    return gitSyncWords({ url: settings?.url ?? "" }, () => gitSync.branches(syncing()));
  });
  // Another branch (Q727): what waits is sent, then the website takes the branch's version, or starts it.
  ipc.handle("git-sync:switch", async (branch) => {
    const settings = gitSync.settings(syncing().id);
    if (!syncer || !settings) throw new Error(t.site.gitSync.errors.unreachable);
    const e = t.site.gitSync.errors;
    try {
      await syncer.switchTo(branch);
    } catch (error) {
      if (error instanceof GitSyncError && error.kind === "busy") throw new Error(e.busy);
      if (error instanceof GitSyncError && error.kind === "unsent") throw new Error(e.unsent);
      if (error instanceof GitSyncError && error.kind === "rejected") throw new Error(e.rejectedBranch(error.message));
      await gitSyncWords({ url: settings.url }, () => Promise.reject(error));
    }
    await syncer.idle();
    emitHistory();
    return gitSyncState();
  });
  // Get mine back (Q737): the version before the repository's, restored, goes to the branch as a new commit.
  ipc.handle("git-sync:mine-back", () => {
    const mine = syncer?.status()?.conflict?.mine;
    if (!mine) return historyEntries();
    const entries = goBack(mine);
    syncer?.dismiss();
    return entries;
  });
  ipc.handle("git-sync:disconnect", async () => {
    syncer?.close();
    syncer = undefined;
    ipc.emit("git-sync:status", null);
    await gitSync.disconnect(syncing().id);
    return gitSyncState();
  });
  // The media library (Q158, Q168) and the maker's image search (Q150).
  const mediaRoot = () => {
    if (!current) throw new Error("No project is open.");
    return current.path;
  };
  const datasourceLabel = (name: string) => {
    try {
      return contentSource().definition(name).definition?.label ?? titleOf(name);
    } catch {
      return titleOf(name);
    }
  };
  const smallCopies = new Map<string, string>();
  const smallCopy = async (bytes: Buffer, key?: string) => {
    if (key && smallCopies.has(key)) return smallCopies.get(key)!;
    const { default: sharp } = await import("sharp");
    const out = await sharp(bytes, { animated: false })
      .rotate()
      .resize({ width: 320, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
    const url = `data:image/webp;base64,${out.toString("base64")}`;
    if (key) smallCopies.set(key, url);
    return url;
  };
  ipc.handle("media:list", () => {
    if (!current) return [];
    const root = mediaRoot();
    const files = usingFiles(root);
    return libraryFiles(root).map((path): MediaItem => {
      const info = mediaInfo(diskSource(root), path);
      const uses = usesOf(path, files);
      return {
        path,
        name: path.slice("media/".length),
        size: statSync(join(root, path)).size,
        image: mediaKind(path) === "image",
        ...(info?.alt ? { alt: info.alt } : {}),
        ...(info?.credit ? { credit: info.credit } : {}),
        ...(info?.generated
          ? { generated: { model: info.generated.model, prompt: info.generated.prompt, date: info.generated.date } }
          : {}),
        uses,
        usesLabel: usesLabel(uses, datasourceLabel),
      };
    });
  });
  ipc.handle("media:thumbnail", async (path) => {
    const root = mediaRoot();
    if (!/^media\/[\w][\w.-]*$/.test(path) || mediaKind(path) !== "image") return null;
    const abs = join(root, path);
    if (!existsSync(abs)) return null;
    if (path.toLowerCase().endsWith(".svg")) return `data:image/svg+xml;base64,${readFileSync(abs).toString("base64")}`;
    return smallCopy(readFileSync(abs), `${abs}:${statSync(abs).mtimeMs}`).catch(() => null);
  });
  ipc.handle("media:add-files", (paths) => editor.addMedia(paths));
  // "Replace…" in the preview (Q159): the app's own picker opens over the window, and answers.
  const picking = new Map<number, (path: string | null) => void>();
  let picks = 0;
  function pickImage(): Promise<string | null> {
    const id = ++picks;
    return new Promise((resolve) => {
      picking.set(id, resolve);
      ipc.emit("media:pick-request", { id });
    });
  }
  ipc.handle("media:picked", (id, path) => {
    picking.get(id)?.(typeof path === "string" ? path : null);
    picking.delete(id);
  });
  ipc.handle("media:choose-files", async () => {
    if (env.background) return null;
    const answer = await dialog.showOpenDialog(dialogParent(), { properties: ["openFile", "multiSelections"] });
    if (answer.canceled || !answer.filePaths.length) return null;
    return editor.addMedia(answer.filePaths);
  });
  ipc.handle("media:search", async (query) => {
    const result = await images.search(query, 12);
    const found = await Promise.all(
      result.images.map(async (image): Promise<MediaFound> => {
        const bytes = await images.preview(image);
        const thumb = bytes ? await smallCopy(bytes).catch(() => undefined) : undefined;
        return {
          id: image.id,
          title: image.title,
          width: image.width,
          height: image.height,
          credit: image.credit,
          ...(thumb ? { thumb } : {}),
        };
      }),
    );
    return { images: found, failed: result.failed };
  });
  ipc.handle("media:add-found", (id, alt) => editor.addFoundImage(images, id, alt));
  ipc.handle("media:set-alt", (path, alt) => editor.setMediaAlt(path, alt));
  ipc.handle("media:delete", (path) => {
    editor.deleteMedia(path, datasourceLabel);
  });
  ipc.handle("media:rename", (path, name) => ({ path: editor.renameMedia(path, name).path }));
  ipc.handle("gallery:add", (id) => {
    const route = preview.state().route;
    const file = route !== null ? preview.runtime?.resolve(route) : undefined;
    if (!file) throw new Error("Open a page first.");
    return editor.apply({ type: "insert", file, before: "auto", block: id });
  });
  ipc.handle("comments:list", () => (current ? comments.list(current.id) : []));
  ipc.handle("comments:send", () => sendComments());
  ipc.handle("comments:discard", () => void discardComments());
  ipc.handle("preview:page-menu", (route) => pageMenu(route));
  // The bar's view, mode and screen, in one menu when the window is too narrow for their buttons.
  ipc.handle(
    "preview:bar-menu",
    (state, at) =>
      new Promise<PreviewBarChoice | null>((resolve) => {
        const mac = process.platform === "darwin";
        const radio = (choice: PreviewBarChoice, label: string, checked: boolean, command?: Command) => ({
          type: "radio" as const,
          label,
          checked,
          accelerator: command && acceleratorOf(command, mac),
          registerAccelerator: false,
          click: () => resolve(choice),
        });
        const items: Electron.MenuItemConstructorOptions[] = [
          ...(state.view
            ? [
                radio("view-page", t.preview.barMenu.onePage, state.view === "page"),
                radio("view-pages", t.commands["all-pages"], state.view === "pages", "all-pages"),
                { type: "separator" as const },
              ]
            : []),
          radio("mode-edit", t.commands["mode-edit"], state.mode === "edit", "mode-edit"),
          radio("mode-comment", t.commands["mode-comment"], state.mode === "comment", "mode-comment"),
          radio("mode-visitor", t.commands["mode-visitor"], state.mode === "visitor", "mode-visitor"),
          { type: "separator" },
          radio("screen-fit", t.commands["screen-fit"], state.width === "fit", "screen-fit"),
          radio("screen-desktop", t.commands["screen-desktop"], state.width === "desktop", "screen-desktop"),
          radio("screen-tablet", t.commands["screen-tablet"], state.width === "tablet", "screen-tablet"),
          radio("screen-phone", t.commands["screen-phone"], state.width === "phone", "screen-phone"),
          { type: "separator" },
          {
            type: "checkbox",
            label: t.preview.barMenu.sideways,
            checked: !!state.landscape,
            enabled: state.landscape !== null,
            click: () => resolve("rotate"),
          },
        ];
        const zoom = win.webContents.getZoomFactor();
        Menu.buildFromTemplate(items).popup({
          window: win,
          x: Math.round(at.x * zoom),
          y: Math.round(at.y * zoom),
          // Closed without a choice; on macOS the item's click comes after the menu closes.
          callback: () => setTimeout(() => resolve(null), 100),
        });
      }),
  );
  ipc.handle("preview:set-view", (view, route) => preview.setView(view === "pages" ? "pages" : "page", { route }));
  ipc.handle("preview:open-page", (route) => preview.openPage(route));
  ipc.handle("preview:set-mode", (mode) => preview.setMode(mode === "visitor" || mode === "comment" ? mode : "edit"));
  ipc.handle("agent:status", () => agent.status());
  ipc.handle("agent:sign-in", (method) => {
    if (!env.background) agent.signIn(method);
  });
  ipc.handle("agent:cancel-sign-in", () => agent.cancelSignIn());
  ipc.handle("agent:open-sign-in-page", () => {
    const url = auth.signInUrl;
    if (url?.startsWith("https://") && !env.background) void shell.openExternal(url);
  });
  ipc.handle("agent:set-api-key", (key) => {
    agent.setApiKey(key);
    return agent.status();
  });
  ipc.handle("agent:set-key", (account, key) => {
    if (!KEY_ACCOUNTS.includes(account)) throw new Error("Unknown account.");
    agent.setKey(account, key);
    return agent.status();
  });
  ipc.handle("agent:check-accounts", () => agent.checkAccounts({ signIn: !env.agentReplay }));
  ipc.handle("agent:set-vertex-gcloud", (project) => {
    agent.setVertexGcloud(project);
    return agent.status();
  });
  ipc.handle("agent:chatgpt-sign-in", () => {
    if (!env.background) agent.signInChatGPT();
  });
  ipc.handle("agent:chatgpt-cancel", () => agent.cancelChatGPT());
  ipc.handle("agent:chatgpt-sign-out", async () => {
    await agent.signOutChatGPT();
    return agent.status();
  });
  ipc.handle("agent:antigravity-sign-in", (code) => {
    // In the background the CLI's sign-in would open a browser: only when a check asks for it,
    // for its fake of the CLI or for a real sign-in it waits on (agent-antigravity.e2e.ts).
    if (!env.background || process.env.SPAKA_AGY_FAKE_LOGIN === "1") void agent.signInAntigravity(!!code);
  });
  ipc.handle("agent:antigravity-code", (code) => agent.antigravityCode(code));
  ipc.handle("agent:antigravity-cancel", () => agent.cancelAntigravity());
  ipc.handle("agent:antigravity-open-page", () => {
    const url = agy.status().signInUrl;
    if (url?.startsWith("https://accounts.google.com/") && !env.background) void shell.openExternal(url);
  });
  ipc.handle("agent:antigravity-sign-out", async () => {
    await agent.signOutAntigravity();
    return agent.status();
  });
  ipc.handle("agent:set-model", async (model) => {
    if (!current) throw new Error("No project is open.");
    const project = changed(projects.update(current.id, { model }));
    await agent.setModel(project, model);
    return project;
  });
  ipc.handle("agent:set-mode", async (mode) => {
    if (!current) throw new Error("No project is open.");
    if (mode !== "build" && mode !== "plan") throw new Error("Unknown mode.");
    const project = changed(projects.update(current.id, { mode }));
    await agent.setMode(project, mode);
    return project;
  });
  ipc.handle("agent:set-effort", async (effort) => {
    if (!current) throw new Error("No project is open.");
    if (!isEffort(effort)) throw new Error("Unknown effort level.");
    const project = changed(projects.update(current.id, { effort }));
    await agent.setEffort(project, effort);
    return project;
  });

  // For automated checks: the main process's objects, reachable from Playwright's evaluate().
  if (env.background)
    Object.assign(globalThis, {
      spaka: {
        win,
        projects,
        preview,
        agent,
        piAccounts,
        peek,
        tips,
        settings,
        pageItems,
        images,
        editor,
        templates,
        checks,
        replayed,
        replayHolds,
        packagesIn: () => packagesIn,
        kitFor,
        /** The site's time (Q690), for a shoot at its template's clock: its pages here, its modules in their process. */
        clock: async (root: string, at: number | null) => {
          setClock(at);
          const server = preview.serverOf(root);
          await server?.clock(at);
          return server !== undefined;
        },
      },
    });

  await (devUrl ? win.loadURL(devUrl) : win.loadFile(join(here, "../renderer/index.html")));

  app.on("window-all-closed", () => app.quit());
  let sealing = false;
  app.on("before-quit", (event) => {
    if (sealing) return;
    sealing = true;
    agent.close();
    thumbnails.close();
    // A key or a sign-in just changed is written before the app ends.
    event.preventDefault();
    void allSealed().finally(() => app.quit());
  });
}

main().catch((error) => {
  console.error("[spaka] failed to start", error);
  app.exit(1);
});

/** A generated image for the checks: a plain color in the shape asked, no account used. */
async function plainImage(aspect: string): Promise<GeneratedImage> {
  const [w, h] = aspect.split(":").map(Number) as [number, number];
  const { default: sharp } = await import("sharp");
  const data = await sharp({
    create: {
      width: Math.round((1024 * w) / Math.max(w, h)),
      height: Math.round((1024 * h) / Math.max(w, h)),
      channels: 3,
      background: "#7a8c6e",
    },
  })
    .png()
    .toBuffer();
  return { data, mimeType: "image/png" };
}
