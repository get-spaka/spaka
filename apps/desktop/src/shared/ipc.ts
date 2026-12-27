// The contract between the app's interface (renderer) and its main process.
//
// Every channel is listed here with its argument and answer types, so that
// both sides are checked against the same definition. The preload exposes
// only these channels, and the main process accepts them only from the
// interface's own main frame.

import type { ConversationMessage, HeldConversation, QuestionAnswer } from "./conversation";
import type { Format, Frame, Frames } from "./frame";
import type { Command } from "./shortcuts";

/** Where the app's own update stands (Q367): found and downloading, then ready to restart into. */
export type UpdateState =
  | { state: "idle" }
  | { state: "downloading"; version: string }
  | { state: "ready"; version: string };

export type AppInfo = {
  version: string;
  platform: string;
  background: boolean;
  /** The folder new websites go into. */
  projectsDir: string;
  versions: { electron: string; chromium: string; node: string };
  /** Whether this copy of Spaka sends the anonymous statistics: a packaged app with its key. */
  sendsStatistics: boolean;
};

/**
 * Why Spaka's sandbox does not start on Linux (Q816, Q819): Ubuntu's AppArmor refused it, the kernel
 * gives ordinary programs no user namespace, its files are missing from the app, or anything else.
 */
export type SandboxCause = "apparmor" | "namespaces" | "missing" | "other";

/** Why Spaka's sandbox refused, and its own words. */
export type SandboxFailure = { state: "failed"; cause: SandboxCause; words: string };

/**
 * Whether Spaka's sandbox holds: on Linux, checked at start-up and again on demand; elsewhere always
 * ready. A check that runs after a failure keeps it, which stands until the check says otherwise.
 */
export type SandboxState = { state: "ready" } | { state: "checking"; failed?: SandboxFailure } | SandboxFailure;

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** Build, the usual way, or plan mode, where the agent writes nothing and hands in a plan (Q286). */
export type AgentMode = "build" | "plan";

/** A project as the sidebar lists it. */
export type ProjectSummary = { id: string; name: string; path: string };

/**
 * A project as the sidebar lists it (Q393-Q395): when it was created in
 * Spaka, and when its website last changed (its history's latest snapshot),
 * which opening it does not change.
 */
export type ListedProject = ProjectSummary & { createdAt: number; updatedAt: number };

/** The orders the sidebar can list the projects in (Q394), the first by default. */
export const PROJECT_ORDERS = ["updated", "name", "created"] as const;
export type ProjectOrder = (typeof PROJECT_ORDERS)[number];

/** An open project. `siteUrl` is where the maker put the exported site online. */
export type ProjectInfo = ProjectSummary & {
  model: string;
  effort: Effort;
  siteUrl?: string;
  /** Where each collected datasource's form sends in a static export (Q178). */
  formServices?: Record<string, string>;
  /** The template the website started from, if any (Q245). */
  template?: { id: string; version: string };
  /** The Build / Plan selector, kept for the website (Q296); Build when absent. */
  mode?: AgentMode;
  /** Where the website starts in its address (Q586), as "/a/b/"; the root ("/") when absent. */
  basePath?: string;
};

/**
 * A page type in the list of a template's adaptation (Q303, Q305): to do, being
 * adapted, adapted and waiting for the maker to look at it, done, or taken off
 * the website. `new`: a page the template lacked, built from the gallery (Q310).
 */
export type AdaptationStepStatus = "todo" | "doing" | "ready" | "done" | "removed";
export type AdaptationStep = { route: string; name: string; status: AdaptationStepStatus; new?: boolean };
/**
 * A website being adapted from its template, page type by page type (Q302-Q313):
 * `chosen` once the maker kept its pages, `next` the page type the maker picked
 * to come next (Q313).
 */
export type AdaptationState = { chosen: boolean; steps: AdaptationStep[]; next?: string };

/** Where a skill comes from (ADR 0010): shipped with Spaka, the maker's for all projects, or the project's. */
export type SkillOrigin = "spaka" | "app" | "project";
export type SkillInfo = { origin: SkillOrigin; name: string; description: string; path: string };

/** The kinds of the gallery's blocks (Q92, Q196), in the order a page usually has them. */
export const BLOCK_KINDS = [
  "banner",
  "header",
  "hero",
  "about",
  "features",
  "services",
  "stats",
  "steps",
  "logos",
  "team",
  "testimonials",
  "gallery",
  "blog",
  "events",
  "menu",
  "products",
  "pricing",
  "comparison",
  "faq",
  "contact",
  "forms",
  "newsletter",
  "cta",
  "footer",
  // An app's (Q717), offered to a project made with Basecoat alone.
  "app-shell",
  "app-controls",
  "app-forms",
  "app-tables",
  "app-lists",
  "app-stats",
  "app-calendar",
  "app-boards",
  "app-messages",
  "app-panels",
  "app-access",
  "app-states",
  "app-map",
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
/** The kit a kind of block is written with (Q717): an `app-…` kind is an app's, in Basecoat; the others a website's, in daisyUI. */
export function kitOfKind(kind: string): "daisyui" | "basecoat" {
  return kind.startsWith("app-") ? "basecoat" : "daisyui";
}
/** The type of the data a block dragged from the Blocks tab carries: its id. */
export const BLOCK_DRAG_TYPE = "application/x-spaka-block";
/** A block of the gallery, as described in its block.json. */
export type GalleryBlock = {
  id: string;
  kind: BlockKind;
  name: string;
  description: string;
  tags: string[];
  mood: string[];
  synonyms: string[];
  /**
   * A data block's datasource (Q194, Q197, Q201): a collection keeps its name
   * for the whole site; a section list is named after the page it is dropped on.
   */
  data?: { name: string; family: "collection" | "section" };
  /** One of the project's own blocks, in its blocks/ folder: the design of the template it started from (Q235). */
  design?: boolean;
};

/** Values of the theme's core variables, by name ("--theme-color-primary" → "#9a3412"). */
export type ThemeValues = Record<string, string>;
/** The mode the Theme tab sets on a site with Light & dark (ADR 0017). */
export type ThemeMode = "light" | "dark";
/** A palette of a website just deleted, with its place in the list and its website, for Undo (Q780). */
export type DeletedPalette = { palette: SavedPalette; at: number; project: string };

/** One of this website's palettes (Q566): made by the agent for it, kept in Spaka's data for that website. */
export type SavedPalette = {
  id: string;
  name: string;
  dark: boolean;
  /** Its `--theme-color-*` values. */
  colors: ThemeValues;
  saved?: string;
};
/** A font the Theme tab offers (Q93): the system's own, or one shipped with Spaka and copied into the project. */
export type FontChoice = { id: string; name: string; category: string; stack: string; shipped: boolean };

/** Where a connector is kept (ADR 0010): the app's data, or the project's folder. */
export type ConnectorScope = "app" | "project";
/**
 * - on: the agent gets it;
 * - needs-approval: a project's local program, not approved on this machine;
 * - needs-secret: a value the connector needs is not set here;
 * - replaced: the project has a connector of the same name.
 */
export type ConnectorState = "on" | "needs-approval" | "needs-secret" | "replaced";
export type ConnectorInfo = {
  scope: ConnectorScope;
  name: string;
  kind: "remote" | "local";
  /** The address, or the command line. */
  target: string;
  secrets: { name: string; set: boolean }[];
  state: ConnectorState;
  /** As the agent's kit reports it, once the agent started with it. */
  status?: "connected" | "failed" | "needs-auth" | "pending" | "disabled";
  error?: string;
  /** A remote connector's sign-in settings, when not the default (Q108). */
  oauth?: { clientId?: string; callbackPort?: number; authServerMetadataUrl?: string };
};
export type ConnectorDraft = {
  name: string;
  kind: "remote" | "local";
  /** The address, or the command line. */
  target: string;
  transport?: "http" | "sse";
  /** Header values (remote) or environment variables (local), kept encrypted by the app. */
  secrets?: { name: string; value: string }[];
  /** For a remote connector whose service wants an app declared with it (Q108); empty fields are left out. */
  oauth?: { clientId?: string; callbackPort?: string; authServerMetadataUrl?: string };
};

/** A way of exporting, as the Publish dialog lists it (Q181): whether this website can use it and what it needs. */
export type PublishChoice = {
  id: string;
  needs: { managementToken: boolean; formServices: boolean };
  /** Why this website cannot use it: the collected datasources a page shows. */
  refused?: string[];
};
export type PublishInfo = {
  choices: PublishChoice[];
  /** The collected datasources the pages have a form for. */
  forms: string[];
  /** The way this website was last published on this machine, chosen again when the dialog opens. */
  last?: string;
};
/**
 * A hosting service of the Publish dialog's row (Q571), whose own steps the
 * dialog shows (Q583): the way its logo publishes, and how.
 */
export type ElsewhereHost = "cloudflare" | "github" | "server" | "folder";
/** One step of putting an export online, worded by the app under its builder's id and its own. */
export type GuideStep = { id: string; command?: string };
/** A page the Publish dialog opens: a hosting service's, or its help on domain names. */
export type ExportLink = "cloudflare" | "github" | "cloudflare-domain" | "github-domain" | "worker-domain";

/** One of a website's packages, as its settings list it (Q520). */
/** A website's secret as its settings show it (Q558): never its value. */
export type SecretInfo = {
  name: string;
  /** Whether it has a value; one the server modules read without a value is missing. */
  set: boolean;
  /** What it is for, as the agent said when it asked for it. */
  purpose?: string;
  /** When it was given, ISO. */
  at?: string;
  /** The server modules that read it, server/book.ts. */
  readBy: string[];
  /** The plugin that declares it (Q658), @get-spaka/email. */
  plugin?: string;
  /** Kept by Spaka for its plugin's setup, never given to the website's server (Q662). */
  keptBySpaka?: true;
};

/** An e-mail a server module sent in the preview, kept by Spaka and never sent (Q660). */
export type KeptMail = {
  id: string;
  /** When it was sent, ISO. */
  at: string;
  from?: string;
  to: string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
};

/** Where a plugin stands, as its setup module says (Q663), or as Spaka sees it without one. */
export type PluginStateKind = "ready" | "waiting" | "missing" | "failed";
/** A line of a plugin's State group: what it is, its state, and the action it offers. */
export type PluginStateRow = {
  label: string;
  detail?: string;
  state?: PluginStateKind;
  action?: { id: string; label: string };
};
/** A DNS record a plugin needs, its name in full: resend._domainkey.true-line.spaka.page. */
export type PluginRecord = { type: "TXT" | "CNAME" | "MX"; name: string; content: string; priority?: number };
/** A plugin's state, read by running its setup module. */
export type PluginSetupState = {
  state: PluginStateKind;
  rows: PluginStateRow[];
  /** The DNS records it needs, which the maker copies when Spaka cannot set them (an advanced view otherwise). */
  records?: PluginRecord[];
  /** Whether the records are for the maker to copy, shown at once. */
  recordsToCopy?: boolean;
  /** When Spaka last read it, ISO. */
  at: string;
};
/** A plugin's setting as the maker sees it (Q664). */
export type PluginSettingInfo = {
  name: string;
  label: string;
  purpose: string;
  value?: string;
  default?: string;
  set: boolean;
};
/** A plugin's secret as its page shows it: never its value. */
export type PluginSecretInfo = {
  name: string;
  purpose: string;
  where?: string;
  optional?: boolean;
  keptBySpaka?: true;
  set: boolean;
  at?: string;
};

export type PackageInfo = {
  name: string;
  /** As package.json asks for it: the exact version Spaka wrote, or a range written by hand. */
  specifier: string;
  /** The version installed; none until it is. */
  version?: string;
  license?: string;
  /** Where it comes from: npm's registry, until private registries and git repositories (Q502). */
  source: "npm";
  /** Where the site's own modules import it: scripts/ for the browser, server/ for its server (Q508). */
  sides: ("browser" | "server")[];
  /** What visitors' browsers download of it, compressed, once its modules are made (ADR 0013). */
  weight?: number;
  /**
   * One of Spaka's plugins (ADR 0020): what it gives, its secrets, given or
   * not (Q656), its settings (Q664), whether it has a setup module and its
   * state when last read (Q663).
   */
  plugin?: {
    gives: string;
    secrets: PluginSecretInfo[];
    settings?: PluginSettingInfo[];
    setup?: boolean;
    last?: PluginSetupState;
  };
};
export type ExportResult = {
  folder: string;
  /** "static", "node", "cloudflare". */
  builder: string;
  pages: string[];
  files: number;
  warnings: string[];
  guide: GuideStep[];
};

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * A tooltip of the preview's bar, drawn over the page by a view of its own
 * (Q329): its text and shortcut, where it is in the window in CSS pixels, and
 * the styles it has in the interface.
 */
export type OverTip = {
  text: string;
  keys?: string;
  rect: Rect;
  style: { background: string; color: string; font: string; padding: string; borderRadius: string };
};
/**
 * A tablet or a phone shown in the preview (Q110): the page is laid out at the
 * device's size, drawn at `scale` to fit the column, its corners rounded.
 */
/** A screen the page is laid out at and drawn smaller; `mobile` but for a large screen zoomed out. */
export type DeviceView = { width: number; height: number; scale: number; radius: number; mobile?: boolean };

export type PreviewState = {
  /** The page's address inside the project ("/", "/menu"), or null when nothing is shown. */
  route: string | null;
  title: string;
  /** The project's pages, a page per record among them (Q147, Q164). */
  routes: PageRoute[];
  loading: boolean;
  mode: PreviewMode;
  /** A short hash of the project's theme: the gallery's thumbnails are drawn again when it changes. */
  theme: string;
  /** One page, or every page as thumbnails (Q128). */
  view: PreviewView;
  /** The page the agent is writing, while it is (Q134). */
  writing: string | null;
};

export type PreviewView = "page" | "pages";
/** What the preview's bar shows, for its menu. */
export type PreviewBarMenu = {
  view: PreviewView | null;
  mode: PreviewMode;
  width: "fit" | "desktop" | "tablet" | "phone";
  landscape: boolean | null;
};
export type PreviewBarChoice =
  | "view-page"
  | "view-pages"
  | "mode-edit"
  | "mode-comment"
  | "mode-visitor"
  | "screen-fit"
  | "screen-desktop"
  | "screen-tablet"
  | "screen-phone"
  | "rotate";

/**
 * A page of the project: its address and file; for a record's page, its
 * record, the datasource's label it is grouped under and its name (Q164);
 * `generated` for a page the runtime makes, the image credits (Q157).
 */
export type PageRoute = {
  route: string;
  file: string;
  record?: { datasource: string; id: string };
  group?: string;
  title?: string;
  generated?: boolean;
};

/**
 * A zoom between the page and the thumbnails (Q133): to the thumbnails, from a
 * picture of the page shown (`url`); to a page, from its thumbnail.
 */
export type PreviewZoom = { to: PreviewView; route: string; url?: string };

/** The page a zoom goes to is loaded and drawn at its size, out of sight: the zoom may land (Q142). */
export type PreviewZoomReady = { route: string };

/** A page's thumbnail in the "All pages" view: where it goes, and whether it is on screen (Q130). */
export type GridCell = {
  route: string;
  /** What shows of it: a thumbnail partly scrolled out is cut to the part on screen. */
  rect: Rect;
  visible: boolean;
  /** How much of its top is scrolled out, in the interface's pixels: its page moves up by as much. */
  clipTop?: number;
};

/**
 * The accounts an agent runs on (Q269, Q275, Q280, Q761-Q762): Claude through
 * the official binary, and in Spaka's own harness ChatGPT Plus or Pro, an
 * OpenAI key, a Gemini key, Vertex AI on a key of its express mode or gcloud's
 * sign-in, an OpenRouter key and a Mistral key.
 */
export const AGENT_ACCOUNTS = [
  "claude",
  "chatgpt",
  "antigravity",
  "openai",
  "gemini",
  "vertex",
  "openrouter",
  "mistral",
] as const;
export type AgentAccount = (typeof AGENT_ACCOUNTS)[number];
/** The accounts of Spaka's own harness that the maker gives a key for. */
export type KeyAccount = "openai" | "gemini" | "vertex" | "openrouter" | "mistral";
export const KEY_ACCOUNTS: readonly KeyAccount[] = ["openai", "gemini", "vertex", "openrouter", "mistral"];

/**
 * The account of a project's model: "gemini/gemini-4-hydrogen" is the Gemini
 * key's, "openrouter/openai/gpt-6.2-sol" OpenRouter's (cut at the first slash);
 * an id without one, Claude's.
 */
export function accountOf(model: string): AgentAccount {
  const prefix = model.includes("/") ? model.slice(0, model.indexOf("/")) : "";
  return (AGENT_ACCOUNTS as readonly string[]).includes(prefix) && prefix !== "claude"
    ? (prefix as AgentAccount)
    : "claude";
}

/** A model the maker can pick, with the effort levels it accepts and the account it runs on. */
export type ModelChoice = {
  id: string;
  name: string;
  efforts: Effort[];
  account: AgentAccount;
  /** The account's default for a new website when the model asked for is on an account not connected (Q413-Q414). */
  default?: boolean;
  /** False for a model that reads no image (Devstral 2): the look's pictures and the maker's images reach it as a line saying so. */
  images?: false;
};

export type SignInMethod = "claudeai" | "console";

export type AgentStatus = {
  /** "unknown" until the first check. */
  auth: "unknown" | "signed-in" | "signed-out" | "signing-in";
  /** How the agent is signed in: "claude.ai", "console", "api_key"… as the binary says. */
  method?: string;
  hasApiKey: boolean;
  /** While signing in: the page to open if the browser did not open by itself. */
  signInUrl?: string;
  signInFailed?: boolean;
  /** The accounts of Spaka's own harness that are connected. */
  accounts: Record<Exclude<AgentAccount, "claude">, boolean>;
  /** Vertex AI on gcloud's sign-in: its project, and whether gcloud's sign-in is on this computer. */
  vertexGcloud?: { project: string; signedIn: boolean };
  /** Sign in with ChatGPT under way, or how it failed. */
  chatgpt: { signingIn: boolean; failed?: string };
  /** Antigravity on the maker's Google AI plan (Q789-Q802). */
  antigravity: AntigravityStatus;
  /** The models of the connected accounts. */
  models: ModelChoice[];
  /** What went wrong with connected accounts, by account; an account that works is not listed (Q776). */
  trouble?: Partial<Record<AgentAccount, AccountTrouble>>;
};

/**
 * What went wrong with a connected account (Q776): its sign-in ended, its key
 * was refused, its provider did not answer (the connection, or the provider),
 * or its plan's quota is used up until a time (Q801).
 */
export type AccountTrouble = "ended" | "refused" | "unreachable" | "quota";

/** Antigravity's account as the screens show it (Q789-Q802). */
export type AntigravityStatus = {
  /** Offered on this system: wherever Spaka's sandbox runs the CLI, macOS and Windows (slice 9). */
  available: boolean;
  /** Google's sign-in under way in the maker's browser, the page to open if it did not open, or how it failed. */
  signingIn: boolean;
  signInUrl?: string;
  /** Signing in with a code: Google's page shows one, which the maker gives Spaka. */
  awaitingCode?: boolean;
  /** The code given, the CLI checking it with Google. */
  checkingCode?: boolean;
  failed?: string;
  /** It failed on the code given. */
  codeRefused?: boolean;
  /** Spaka's copy of the CLI being downloaded the first time (Q800). */
  download?: { received: number; total: number };
  /** The CLI's version Spaka runs. */
  version: string;
  /** The maker's plan, as Google names it ("Google AI Pro"), once a session told it. */
  plan?: string;
  /** With the quota used up (Q801): when it comes back, if Google said. */
  quotaUntil?: number;
};

/** Whether an account is connected, whatever its trouble; Claude's while its state is unknown counts. */
export function accountConnected(status: AgentStatus, account: AgentAccount): boolean {
  return account === "claude" ? status.auth === "signed-in" || status.auth === "unknown" : status.accounts[account];
}

/**
 * Whether any connected account can still work (Q774): one whose sign-in ended
 * or key was refused cannot; one that did not answer may, once the connection is back.
 */
export function workingAccount(status: AgentStatus): boolean {
  return AGENT_ACCOUNTS.some((a) => {
    const trouble = status.trouble?.[a];
    return accountConnected(status, a) && trouble !== "ended" && trouble !== "refused" && trouble !== "quota";
  });
}

/**
 * Whether a model's account is connected now and has no trouble (Q775); Claude's
 * while its state is unknown counts as connected.
 */
export function accountReady(status: AgentStatus, model: string): boolean {
  const account = accountOf(model);
  return accountConnected(status, account) && !status.trouble?.[account];
}

/** Whether any account is connected, or may be: the first launch's panel shows when none is (Q275). */
export function anyAccount(status: AgentStatus): boolean {
  return status.auth === "signed-in" || status.auth === "unknown" || Object.values(status.accounts).some(Boolean);
}

/** The model a new website gets: the one asked for if its account is connected, or the first connected account's default. */
export function usableModel(status: AgentStatus, model: string): string {
  if (accountReady(status, model)) return model;
  const first = status.models[0];
  if (!first) return model;
  return (status.models.find((m) => m.account === first.account && m.default) ?? first).id;
}

/** One version of the project in its history, most recent last. */
export type HistoryEntry = {
  id: string;
  at: number;
  kind: "start" | "turn" | "outside" | "restore" | "hand" | "sync";
  label: string;
  /** The project's files are as this version has them. */
  current: boolean;
};

/**
 * An edit the maker makes by hand, written by the app (Q90). `file` is the
 * template, `at` where the element's start tag (or the include) begins, as
 * the trace gives them.
 */
export type EditAction =
  /** `tags` are the element's inline tags as shown, which must be those of the source. */
  | { type: "text"; file: string; at: number; texts: string[]; tags?: string[] }
  | { type: "link"; file: string; at: number; href: string }
  | { type: "duplicate"; file: string; at: number }
  | { type: "delete"; file: string; at: number }
  /** Moves the section starting at `at` to just before the one starting at `before` (null: after the last one). */
  | { type: "move"; file: string; at: number; before: number | null }
  /**
   * Puts a gallery block into the page as a shared part of its own (Q101), before
   * the section starting at `before` (null: after the last one; "auto": where a
   * block of its kind usually goes).
   */
  | { type: "insert"; file: string; before: number | null | "auto"; block: string }
  /**
   * A record's text field written from the preview (Q148): the element at `at`
   * shows it alone; `record` is the record its trace names ("posts/hello").
   */
  | { type: "record-text"; file: string; at: number; record: string; text: string }
  /**
   * An image replaced (Q159): the `src` written in the template, or the
   * record's image field when the template shows one. `from`: a file dropped
   * from the disk, added to media/ first, its address then used.
   */
  | { type: "image"; file: string; at: number; src: string; record?: string; from?: string }
  /**
   * An image written in the template set in its frame (Q547), for some
   * screens: how it sits there, or null for as the template's classes have it.
   */
  | { type: "image-frame"; file: string; at: number; frame: Frame | null; formats: Format[] }
  /**
   * An image of a record's list of images taken out of the list, or moved to
   * another place in it (`to`, its place once moved) (Q356). `record` names
   * the record and the image: "homes/wren#2".
   */
  | { type: "record-item"; file: string; at: number; record: string; op: "remove" }
  | { type: "record-item"; file: string; at: number; record: string; op: "move"; to: number };

/** What the preview needs to know before the maker edits an element. */
export type EditInfo = {
  /** Its text can be edited in place. */
  text: boolean;
  /** Its text is computed by Liquid: the agent changes it. */
  computed: boolean;
  /** It can be duplicated, deleted or moved by hand. */
  movable: boolean;
  /** For an element of a shared part: how many pages use that part. */
  sharedBy: number;
  /** Its text is a record's text field, shown alone: editing it writes the record (Q148). */
  field?: string;
  /** Its text is a record's value of another kind, changed in the Content tab. */
  fromRecord?: boolean;
  /**
   * An image the maker can replace: its address is in the template, or in a
   * record's field (Q159). `list`: it is one of a record's list of images,
   * which holds `count` images when the record was named (Q355, Q356).
   * `frame`: it is written in the template for this place alone, so the maker
   * can set it in its frame (Q547): the frame each screen has now.
   */
  image?: { field?: string; list?: { count?: number }; frame?: Frames };
};

/** The maker's Spaka account (Q576, Q581): signed out, waiting for the e-mail's link, or signed in. */
export type SpakaAccountState =
  | { status: "signed-out"; error?: SpakaAccountError }
  | { status: "signing-in"; email: string; expires: string }
  | { status: "signed-in"; email: string; expires: string };
/** Why the last sign-in did not end signed in, by the code the interface words. */
export type SpakaAccountError =
  | "bad-email"
  | "too-many-sign-ins"
  | "sign-in-over"
  | "signed-out"
  | "unreachable"
  | "cancelled"
  | "failed";
/**
 * The maker's GitHub account, for GitHub Pages (Q587, Q589): not connected;
 * step 1, the code shown until entered on github.com; step 2, connected but
 * the Spaka Publish app not yet installed on the account (`waiting` while
 * Spaka looks for it); connected, the app installed on all or selected
 * repositories.
 */
export type GitHubAccountState =
  | { status: "signed-out"; error?: GitHubAccountError }
  | { status: "code"; code: string; expires: string }
  | { status: "install"; login: string; waiting: boolean }
  | { status: "connected"; login: string; installed: "all" | "selected" };
/** What GitHub says of a repository's name for the website (Q588): free, Spaka's own already, or taken. */
export type GitHubNameCheck =
  | { name: string; status: "invalid" }
  | { name: string; status: "free" | "yours"; url: string }
  | { name: string; status: "taken"; suggestions: string[] };
/** A step of publishing on GitHub Pages: the build's, the upload, then GitHub's own build (Q584). */
export type GitHubPublishStep = "pages" | "images" | "modules" | "files" | "upload" | "build";
/** The open website's place on GitHub Pages: the name proposed, the account, and where it is online. */
export type GitHubPlace = {
  suggested: string;
  login?: string;
  online?: { repo: string; url: string; at: string; repoUrl: string };
};
/**
 * A website Spaka put on GitHub Pages (Q590): its repository ("login/name"),
 * its address, when it was last updated, and the name of the website on this
 * computer last published there, if one was.
 */
export type GitHubSite = { id: string; url: string; repoUrl: string; updatedAt?: string; website?: string };
/** Why the last connection did not end connected, by the code the interface words. */
export type GitHubAccountError = "code-over" | "denied" | "signed-out" | "unreachable" | "cancelled" | "failed";
/** A website of the account, online at spaka.page. */
export type SpakaSite = { name: string; url: string };
/** A step of putting a website online at spaka.page (Q582): the build's, then the upload and the switch. */
export type SpakaPublishStep = "pages" | "images" | "modules" | "files" | "upload" | "switch";
/**
 * A change not online yet (Q591), named by page: a page (added or removed
 * when it is), the pages of a list's records, a datasource's content, the
 * pictures, or files every page shows (styles, parts, the theme).
 */
export type PendingChange =
  | { kind: "page"; route: string; how?: "added" | "removed" }
  | { kind: "records"; group: string }
  | { kind: "content"; datasource: string }
  | { kind: "pictures"; count: number }
  | { kind: "everywhere"; count: number };
/**
 * The open website's state where it is online with one button, at spaka.page
 * or on GitHub Pages (Q591): its address, the name it is published under,
 * when, and its changes not online yet; null changes when it was published
 * before Spaka kept what it published.
 */
export type PublishStatus = {
  service: "spaka" | "github";
  name: string;
  url: string;
  at: string;
  changes: PendingChange[] | null;
};
export type SpakaPlace = { suggested: string; online?: { name: string; url: string; at: string } };
/** What Spaka's hosting says of a name: free, the maker's own already, taken (with names that are free), or not one. */
export type SpakaNameCheck =
  | { name: string; status: "free" | "invalid" | "reserved" }
  | { name: string; status: "yours"; url: string }
  | { name: string; status: "taken"; suggestions: string[] };

/** A project's conversation, as shown: `seq` is the number of the last of its events it holds. */
export type ConversationState = HeldConversation;

/**
 * The pages of the settings window (Q117), in the order of its sidebar: the
 * maker's Spaka account, from the button at its top (Q581), then the categories.
 */
export const SETTINGS_PAGES = ["spaka", "general", "agent", "skills", "connectors", "privacy", "about"] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

/** The interface's appearance (Q330): macOS's, or always light or dark. */
export const APPEARANCES = ["system", "light", "dark"] as const;
export type Appearance = (typeof APPEARANCES)[number];
export const TEXT_SIZES = ["small", "medium", "large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
/** How the agent writes to the maker (Q125); not how it writes the website. */
export const REPLY_STYLES = ["short", "explained", "teaching"] as const;
export type ReplyStyle = (typeof REPLY_STYLES)[number];
/** How much of the agent's work the conversation shows (Q127). */
export const OUTPUT_STYLES = ["discreet", "normal", "detailed"] as const;
export type OutputStyle = (typeof OUTPUT_STYLES)[number];

/** The app's own settings, for every website, kept on this computer. */
export type AppSettings = {
  /** The model and effort a new website starts with. */
  newModel: string;
  newEffort: Effort;
  /** Anonymous usage statistics (decisions: on by default; nothing is sent before the polish step). */
  statistics: boolean;
  /** The interface's appearance (Q330); the website keeps its own theme. */
  appearance: Appearance;
  /** The interface's text size; the website keeps its own. */
  textSize: TextSize;
  replyStyle: ReplyStyle;
  outputStyle: OutputStyle;
  /** A system notification when the agent finishes while Spaka is not in front. */
  notifyDone: boolean;
  /** The tour has been seen, to its end or skipped (Q328, Q340): it no longer opens by itself. */
  tourSeen: boolean;
  /** The welcome screen has been passed, or an account connected (Q771): it no longer shows. */
  welcomeSeen: boolean;
  /** When Claude was last signed in to, or given a key, in milliseconds; 0 before that. The errors before it are settled (#229). */
  claudeSignedInAt: number;
  /** The order of the sidebar's projects (Q394). */
  projectOrder: ProjectOrder;
  /** The model that names a new website (Q407): "auto", the small model of the website's account, or a model's id. */
  namingModel: string;
  /** The model that generates images (Q427): "auto", the website's account's if it can, else a connected one's; or a model's id. */
  imageModel: string;
  /** The order in which a new website takes the connected accounts (Q802); those not listed follow, in Spaka's order. */
  accountOrder: AgentAccount[];
};
export const DEFAULT_APP_SETTINGS: AppSettings = {
  newModel: "claude-opus-5-5",
  newEffort: "high",
  statistics: true,
  appearance: "system",
  textSize: "medium",
  replyStyle: "short",
  outputStyle: "discreet",
  notifyDone: true,
  tourSeen: false,
  welcomeSeen: false,
  claudeSignedInAt: 0,
  projectOrder: "updated",
  namingModel: "auto",
  imageModel: "auto",
  accountOrder: [],
};

/** Every account, in the maker's order (Q802) then Spaka's. */
export function orderedAccounts(order: readonly AgentAccount[]): AgentAccount[] {
  const known = order.filter((a, i) => (AGENT_ACCOUNTS as readonly string[]).includes(a) && order.indexOf(a) === i);
  return [...known, ...AGENT_ACCOUNTS.filter((a) => !known.includes(a))];
}

/** Calls from the interface that get an answer: channel → (args) → answer. */
/** A field of a datasource, as its definition names it (Q146, Q160). */
export type ContentField = {
  name: string;
  kind:
    | "text"
    | "markdown"
    | "number"
    | "boolean"
    | "date"
    | "choice"
    | "image"
    | "images"
    | "link"
    | "list"
    | "links"
    | "email"
    | "phone";
  label?: string;
  required?: boolean;
  choices?: string[];
  /** A maker's field of a collected datasource (Q634, Q650): the maker changes it, never a visitor. */
  private?: boolean;
  /** Its value when a record is sent. */
  default?: unknown;
};

/** A record as the Content tab lists it. */
export type ContentRecordSummary = {
  id: string;
  file: string;
  title: string;
  /** Its image, when its definition has an image field and it has one. */
  image?: string;
  /** What is wrong with it (Q166); `skipped` when its fields do not read at all. */
  problems: string[];
  skipped: boolean;
  /** Its page's address, when the datasource has a page per record. */
  route?: string;
  /** A collected datasource's test record, which only the preview has (Q172, Q185). */
  test?: boolean;
  /** Waiting for the maker's approval (Q174). */
  pending?: boolean;
  /** When a visitor sent it, for a collected datasource's records. */
  submitted?: string;
};

/** A record a published site collected, as its management API gives it (Q177). */
export type PublishedRecord = {
  id: string;
  submitted: string;
  status: "published" | "pending";
  fields: Record<string, unknown>;
};

/** Who the maker is in the commits of a Git sync (Q726). */
export type GitIdentity = { name: string; email: string };
/** A project's Git sync, as the website's settings show it (Q720-Q731, Q736). */
export type GitSyncState =
  | {
      connected: false;
      /** The maker's git's version, when this computer has one (Q722); else Spaka's own, over HTTPS only. */
      git?: string;
      /** The GitHub account connected for GitHub Pages: its connection reaches repositories on github.com. */
      github?: string;
    }
  | {
      connected: true;
      url: string;
      branch: string;
      engine: "system" | "isomorphic";
      /** When the project and the repository were last in step (ISO). */
      lastSynced?: string;
    };
/** What the maker gives to connect a repository. */
export type GitSyncRequest = {
  url: string;
  /** `main` when left out (Q727). */
  branch?: string;
  /** Without git on this computer: an access token, or the GitHub connection for github.com. */
  token?: string;
  github?: boolean;
  /** When their git doesn't say who they are. */
  maker?: GitIdentity;
};
/**
 * Where the project and the repository stand once connected: `started`, the
 * project sent as the repository's first commit (or a new branch's); `in-step`,
 * the repository already holds it as it is; `behind`, it holds it as it was,
 * then more; `diverged`, it holds it, but in no state the project was in.
 */
export type GitSyncOutcome = "started" | "in-step" | "behind" | "diverged";
/** What connecting would do (Q721, Q722). */
export type GitSyncCheck = {
  outcome: GitSyncOutcome;
  engine: "system" | "isomorphic";
  /** The maker's git's version, when it's theirs. */
  git?: string;
  /** Who the maker is, as given or as their git says. */
  maker?: GitIdentity;
};

/** A commit as the Git sync's popover lists it (Q736). */
export type GitSyncCommit = { id: string; title: string; author: string; coAuthors: string[]; at: number };
/** The open website's Git sync at work, for the preview bar's button and its popover (Q725, Q736). */
export type GitSyncStatus = {
  projectId: string;
  url: string;
  branch: string;
  /**
   * `in-step`: nothing waits either way; `syncing`: at work; `waiting`: commits
   * not sent yet, the repository out of reach; `conflict`: the project took the
   * repository's version (Q728); `stopped`: nothing is sent until the maker acts.
   */
  state: "in-step" | "syncing" | "waiting" | "conflict" | "stopped";
  /** When the project and the repository were last in step (ISO). */
  lastSynced?: string;
  /** Commits made here and not sent yet. */
  waiting: number;
  /** After a conflict or a refused push: the branch the project's version went to, and its snapshot (Q737). */
  conflict?: { branch: string; mine?: string; refused?: string };
  /** Why it stopped: a file too large for the host (Q729), the host's refusal, or a failure, with its words. */
  stopped?: { reason: "too-large" | "refused" | "failed"; message: string; file?: string };
  /** The last commits of the branch. */
  recent: GitSyncCommit[];
};

/** What the app can tell of the published site (Q183). */
export type SiteCheck =
  | { ok: true }
  | {
      ok: false;
      reason: "no-address" | "no-token" | "unreachable" | "wrong-token" | "not-spaka" | "failed";
      message: string;
    };

/** A datasource as the Content tab shows it. */
export type ContentDatasource = {
  name: string;
  label: string;
  fields: ContentField[];
  /** The field written below the fields, as the file's text. */
  body?: string;
  /** Listed by a field: no manual order. */
  sort?: { field: string; desc: boolean };
  records: ContentRecordSummary[];
  /** The definition itself does not read. */
  problem?: string;
  /** Records sent by visitors through forms (Q171). */
  collected?: boolean;
  /** Visitors' records wait for the maker's approval (Q174). */
  review?: boolean;
  /** The addresses of the pages that show it (Q210, Q211): none when no page reads it any more. */
  usedBy: string[];
  /** A section list (Q201): the page it was named after, its address, under which the Content tab lists it. */
  section?: { page: string; route: string };
};

/** A record's values as its file has them, for its form. */
export type ContentRecord = {
  id: string;
  file: string;
  values: Record<string, unknown>;
  body: string;
  /** Why its fields do not read, when they do not (Q166). */
  error?: string;
  problems: string[];
  route?: string;
};

/** The credits kept beside an image taken from an open collection (Q151, Q155). */
export type MediaCredit = {
  title?: string;
  author?: string;
  authorUrl?: string;
  license: string;
  licenseUrl?: string;
  source?: string;
  sourceUrl?: string;
};

/** A file of the media library, as the Content tab shows it (Q158, Q168). */
export type MediaItem = {
  path: string;
  name: string;
  size: number;
  image: boolean;
  alt?: string;
  credit?: MediaCredit;
  /** How it was generated, for an image generate_image made (Q428). */
  generated?: { model: string; prompt: string; date: string };
  /** The files that use it, and that said for the maker ("2 pages, Posts (3)"). */
  uses: string[];
  usesLabel: string;
};

/** An image the maker's search found (Q150). */
export type MediaFound = {
  id: string;
  title: string;
  width: number;
  height: number;
  credit: MediaCredit;
  /** A small copy, as a data: URL, when the source gave one in time. */
  thumb?: string;
};

/**
 * What the start screen's chips filter by (Q249, Q263), in their order: a
 * product's own site is `product`, an app template `app` (Q629, Q630).
 */
export const TEMPLATE_CATEGORIES = ["business", "portfolio", "blog", "launch", "event", "product", "app"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

/** A template as the start screen lists it (Q249). */
export type TemplateSummary = {
  id: string;
  version: string;
  name: string;
  description: string;
  category: TemplateCategory;
  tags: string[];
  /** Imported by the maker, rather than one of Spaka's. */
  imported: boolean;
};

/** A page of a template shown large in the start screen (Q541, Q544): its name, and which of its pictures there are. */
export type TemplatePageShot = {
  route: string;
  name: string;
  /** Its pictures' name in pictures/pages/: "home", "menu", "blog-first-post". */
  page: string;
  desktop: boolean;
  phone: boolean;
};

/** A template read from a folder or a .zip, waiting for the maker to add it (Q248); or why it cannot be one. */
export type TemplateImport =
  | { token: string; template: TemplateSummary; cover: string | null; pages: string[] }
  | { problems: string[] };

export type Invokes = {
  "app:info": () => AppInfo;
  /** A web address from the agent's message, opened in the maker's browser (http and https only). */
  "app:open-link": (url: string) => void;
  "app:update-state": () => UpdateState;
  /** Quits and opens the downloaded version (Q378). */
  "app:restart-to-update": () => void;
  /** Whether Spaka's sandbox holds (Q819). */
  "sandbox:state": () => SandboxState;
  /** Tries the sandbox again, as **Check again** does; resolves with the answer. */
  "sandbox:check": () => SandboxState;
  /** Whether a keyring keeps the key of Spaka's secrets; on Linux without one, Spaka's own key does (Q820). */
  "app:keyring": () => boolean;
  /** Opens the settings panel over the window (Q123), at a page. */
  "settings:open": (page?: SettingsPage) => void;
  "settings:get": () => AppSettings;
  "settings:set": (change: Partial<AppSettings>) => AppSettings;
  /** Shows the websites' folder in the Finder. */
  "settings:reveal-projects": () => void;
  /** Shows the open website's folder in the Finder. */
  "projects:reveal": () => void;
  "projects:list": () => ListedProject[];
  "projects:create": (name: string) => ProjectInfo;
  "projects:open": (id: string) => ProjectInfo;
  /** Asks the maker for a folder, then opens it. Null when they cancel. */
  "projects:choose-folder": () => ProjectInfo | null;
  /** What opening from a git repository works with: the maker's git, the GitHub connection, where it goes (Q730). */
  "git-sync:opening": () => { git?: string; github?: string; folder: string };
  /** Opens a project from its git repository, its Git sync connected (Q730, Q731). */
  "git-sync:open": (request: GitSyncRequest) => ProjectInfo;
  "projects:current": () => ProjectInfo | null;
  /** Closes the open project, back to the new-website state. */
  "projects:close": () => void;
  /** A website's name, changed from the sidebar (Q397); its folder keeps its own. */
  "projects:rename": (id: string, name: string) => void;
  "preview:navigate": (route: string) => void;
  "preview:reload": () => void;
  /** A picture of the page shown, as a data URL, for under the publish dialog (Q392); null when none shows. */
  "preview:snapshot": () => string | null;
  /**
   * The native views hidden at once, before a dialog shows over the preview: the
   * page and the "All pages" live thumbnail, which would otherwise stay on top
   * for the frames the interface takes to say so itself.
   */
  "preview:cover": () => void;
  "preview:set-mode": (mode: PreviewMode) => void;
  /** The tour's step in the page (Q332): its veil, or its bubble on the page; null takes them away. */
  "tour:page": (tour: PageTour | null) => void;
  /** The tour was seen to its end or skipped: it no longer opens by itself (Q328). */
  /** The tour ended: through its last step, or skipped. */
  "tour:seen": (how: "finished" | "skipped") => void;
  /** The welcome screen was passed, or an account connected from it or elsewhere: it no longer shows (Q771). */
  "welcome:seen": () => void;
  /** One page or every page (Q128). */
  /** `route`: the page opened, for the zoom from its thumbnail (Q133). */
  "preview:set-view": (view: PreviewView, route?: string) => void;
  /** Opens a page from its thumbnail, zooming to it (Q132, Q133). */
  "preview:open-page": (route: string) => void;
  /** A page's right-click menu in the "All pages" view (Q136). */
  "preview:page-menu": (route: string) => void;
  /**
   * The bar's buttons as a native menu, when the window is too narrow for them, opened at `at` (CSS pixels):
   * the item chosen, or null. `view` is null below two pages, `landscape` on a desktop screen.
   */
  "preview:bar-menu": (state: PreviewBarMenu, at: { x: number; y: number }) => PreviewBarChoice | null;
  "comments:list": () => PageComment[];
  /** Sends the open project's comments to the agent as one message (Q95). */
  "comments:send": () => void;
  "comments:discard": () => void;
  /** The open project's conversation; empty when no project is open. */
  "conversation:get": () => ConversationState | null;
  /** Sends a message to the agent. Without an open project, a new one is created from it. */
  /** `newProject`: the settings of the website a first message creates, and the template it starts from (Q245). */
  /** Sends a message, creating the website first with none open; why it could not, in words the maker reads. */
  "conversation:send": (
    text: string,
    newProject?: {
      model: string;
      effort: Effort;
      template?: string;
      mode?: AgentMode;
    },
  ) => string | undefined;
  "conversation:stop": () => void;
  "conversation:start-over": () => void;
  /** Answers the open project's waiting question card (Q283); words typed in the message box go through conversation:send. */
  "conversation:answer": (cardId: string, answer: QuestionAnswer) => void;
  /** Build: the maker approves the plan the agent waits on (Q290); changes are typed in the message box. */
  "conversation:approve-plan": (cardId: string) => void;
  /** The open website's adaptation from its template (Q302-Q313); null when there is none. */
  "adaptation:get": () => AdaptationState | null;
  /** Continue: the next page type of the adaptation, sent to the agent (Q303); why not, in words the maker reads. */
  "adaptation:continue": () => string | undefined;
  /** A page type still to do, picked to come next (Q313). */
  "adaptation:pick": (route: string) => AdaptationState | null;
  /** A page type still to do, taken off the website (Q307). */
  "adaptation:remove": (route: string) => AdaptationState | null;
  /** A picture of the first screen of one of the open website's page types, for the card of pages (Q302). */
  "adaptation:picture": (route: string) => string | null;
  /** The Build / Plan selector of the open website (Q286, Q296), for its next message. */
  "agent:set-mode": (mode: AgentMode) => ProjectInfo;
  /** The websites whose agent waits for the maker's answer (Q292). */
  "agent:waiting": () => string[];
  "agent:status": () => AgentStatus;
  "agent:sign-in": (method: SignInMethod) => void;
  "agent:cancel-sign-in": () => void;
  /** Opens, in the maker's browser, the sign-in page the binary printed. */
  "agent:open-sign-in-page": () => void;
  /** Keeps an API key for the agent, encrypted by the system; null removes it. */
  "agent:set-api-key": (key: string | null) => AgentStatus;
  "agent:set-model": (model: string) => ProjectInfo;
  "agent:set-effort": (effort: Effort) => ProjectInfo;
  /** Keeps an OpenAI, Gemini or Vertex AI key for Spaka's own harness, encrypted by the system; null removes it. */
  /** Checks the accounts again (Q776): after the connection came back, or a sign-in made elsewhere. */
  "agent:check-accounts": () => AgentStatus;
  "agent:set-key": (account: KeyAccount, key: string | null) => AgentStatus;
  /** Vertex AI on the Google Cloud sign-in made with gcloud, for a project; null stops using it (Q280). */
  "agent:set-vertex-gcloud": (project: string | null) => AgentStatus;
  /** Sign in with ChatGPT: opens the maker's browser; the status says when it is done. */
  "agent:chatgpt-sign-in": () => void;
  "agent:chatgpt-cancel": () => void;
  "agent:chatgpt-sign-out": () => AgentStatus;
  /** Antigravity's Google sign-in (Q789-Q802): in the browser, or with `code`, the code Google's page shows. */
  "agent:antigravity-sign-in": (code?: boolean) => void;
  "agent:antigravity-code": (code: string) => void;
  "agent:antigravity-cancel": () => void;
  /** Google's sign-in page, opened again in the maker's browser (Q805). */
  "agent:antigravity-open-page": () => void;
  "agent:antigravity-sign-out": () => AgentStatus;
  "spaka:account": () => SpakaAccountState;
  /** Sends the e-mail with the link; the account's event says when it is confirmed (Q576). */
  "spaka:sign-in": (email: string) => SpakaAccountState;
  "spaka:cancel-sign-in": () => SpakaAccountState;
  "spaka:sign-out": () => SpakaAccountState;
  /** The account's websites at spaka.page; null when they cannot be read. */
  "spaka:sites": () => SpakaSite[] | null;
  /** Whether a name can be the open website's at spaka.page (Q571). */
  "spaka:check-name": (name: string) => SpakaNameCheck;
  /** Builds the open website as a Worker and puts it online at <name>.spaka.page (Q578). */
  "spaka:publish": (name: string) => ExportResult & { url: string };
  /** Stops the website being put online; what was online stays (Q582). */
  "spaka:cancel-publish": () => void;
  /** The open website's place at spaka.page: the address proposed from its name, and where it is online. */
  "spaka:place": () => SpakaPlace;
  "github:account": () => GitHubAccountState;
  /** Connects GitHub, the code then the app's install (Q589); the account's event says how it ends. */
  "github:connect": () => GitHubAccountState;
  "github:cancel": () => GitHubAccountState;
  "github:disconnect": () => GitHubAccountState;
  /** Reads the app's install again (the settings page, before publishing): the account's event says what changed. */
  "github:check": () => GitHubAccountState;
  /**
   * Opens a page of GitHub's: where the code is entered, the code copied first;
   * the app's install; the install's settings.
   */
  "github:open": (page: "code" | "install" | "manage") => void;
  /** Whether a name can be the open website's repository on the connected account (Q588). */
  "github:check-name": (name: string) => GitHubNameCheck;
  /** Builds the open website as static files and puts it on GitHub Pages in that repository (Q584). */
  "github:publish": (name: string) => ExportResult & { url: string };
  "github:cancel-publish": () => void;
  "github:place": () => GitHubPlace;
  /** The websites Spaka put on the connected account (Q590); null when GitHub does not answer. */
  "github:sites": () => GitHubSite[] | null;
  /** Where the open website is online with one button, and its changes not online yet (Q591); null elsewhere. */
  "publish:status": () => PublishStatus | null;
  /** Asks the maker for the folder to export into. Null when they cancel. */
  "export:choose-folder": () => string | null;
  /** Where the open project was last exported on this machine. */
  "export:last": (builder: string) => string | null;
  "export:choices": () => PublishInfo;
  /** `host`: the hosting service whose steps the export is for, which keeps the folder for its next update (Q583). */
  "export:run": (folder: string, builder: string, host?: ElsewhereHost) => ExportResult;
  /** The folder a hosting service's last export went into, for its update's steps (Q583). */
  "export:host-folder": (host: ElsewhereHost) => string | null;
  /** The folder proposed for a first export, without asking: Documents › Spaka › Exports › the website's name (Q583). */
  "export:default-folder": () => string;
  "projects:set-form-service": (datasource: string, url: string) => ProjectInfo;
  "export:reveal": (folder: string) => void;
  /** Opens one of the hosting services the export guide names, or its help on domain names. */
  "export:open-host": (host: ExportLink) => void;
  "projects:set-site-url": (url: string) => ProjectInfo;
  /** The website's base path (Q586): "/" or empty for the root; refused when it cannot be one. */
  "projects:set-base-path": (path: string) => ProjectInfo;
  /** The open website's packages (Q520). */
  "packages:list": () => PackageInfo[];
  /** Takes one of the open website's packages out, then lists them again (Q520). */
  "packages:remove": (name: string) => PackageInfo[];
  /** The open website's secrets, and those its server modules read without a value (Q558). */
  "secrets:list": () => SecretInfo[];
  /** Gives one of the open website's secrets its value, then lists them again. */
  "secrets:set": (name: string, value: string) => SecretInfo[];
  "secrets:remove": (name: string) => SecretInfo[];
  /** The value given in the card of a secret (Q559): kept by Spaka, the agent told only that it was given. */
  "secrets:provide": (cardId: string, value: string) => void;
  /** The e-mails the open website's server modules sent in the preview, newest first (Q660). */
  "outbox:list": () => KeptMail[];
  "outbox:clear": () => void;
  /** A plugin's state, read by running its setup module (Q663); Spaka's own reading for one without. */
  "plugins:state": (name: string) => PluginSetupState;
  /** Runs one of the actions a plugin's state offers, then reads its state again. */
  "plugins:act": (name: string, action: string) => PluginSetupState;
  /** Chooses a plugin's setting (Q664); empty goes back to its default. Then lists the packages again. */
  "plugins:set-setting": (name: string, setting: string, value: string) => PackageInfo[];
  /** The skills the open project's agent gets, from every origin. */
  "skills:list": () => SkillInfo[];
  /** Asks the maker for a skill's folder. Null when they cancel. */
  "skills:choose-folder": () => string | null;
  "skills:add": (origin: "app" | "project", folder: string) => SkillInfo;
  "skills:remove": (origin: "app" | "project", name: string) => void;
  "connectors:list": () => ConnectorInfo[];
  "connectors:add": (scope: ConnectorScope, draft: ConnectorDraft) => void;
  "connectors:remove": (scope: ConnectorScope, name: string) => void;
  "connectors:set-secrets": (scope: ConnectorScope, name: string, values: Record<string, string>) => void;
  /** Turns on a project's local connector on this machine, as its command is now. */
  "connectors:approve": (name: string) => void;
  /** Starts signing in to a connector; the address opened in the browser, if one was needed. */
  "connectors:sign-in": (name: string) => { url?: string };
  "history:list": () => HistoryEntry[];
  /** Puts the project back as a version had it (a new version is added). */
  "history:restore": (id: string) => HistoryEntry[];
  /** Goes back to the version before the last change. */
  "history:undo": () => HistoryEntry[];
  /** An edit by hand; throws with the reason when it cannot be made. */
  "editing:apply": (action: EditAction) => { label: string; files: string[] };
  /** The templates to start from, by name (Q249, Q396). */
  "templates:list": () => TemplateSummary[];
  /** A template's cover or its animated hover sequence, as a data URL. */
  "templates:picture": (id: string, which: "cover" | "hover") => string | null;
  /**
   * The pages of a template shown large, with their pictures (Q541, Q544),
   * downloaded first if it has to be (Q247, Q545); why it cannot be, in words the maker reads.
   */
  "templates:pages": (id: string) => { pages: TemplatePageShot[] } | { problem: string };
  /** A page's picture at desktop or phone width, as a data URL; null when it has none. */
  "templates:page-picture": (id: string, page: string, device: "desktop" | "phone") => string | null;
  /** Asks for a template folder or .zip and reads it, to be added once the maker has seen it (Q236, Q248); null if none was chosen. */
  "templates:import": () => TemplateImport | null;
  /** Adds an imported template the maker has seen; its summary. */
  "templates:accept-import": (token: string) => TemplateSummary;
  "gallery:list": () => GalleryBlock[];
  /** A block drawn with the open project's theme, as a PNG data URL. */
  "gallery:thumbnail": (id: string) => string;
  /** Puts a block into the page shown, where a block of its kind usually goes. */
  "gallery:add": (id: string) => { label: string; files: string[] };
  /**
   * The theme's core values as theme.css sets them in a mode (light unless
   * said), the fonts the Theme tab offers, Site's own palette of that mode,
   * and whether the site has Light & dark (ADR 0017).
   */
  "theme:get": (mode?: ThemeMode) => {
    values: ThemeValues;
    fonts: FontChoice[];
    own?: ThemeValues;
    lightAndDark: boolean;
    /** The website's kit (Q715): an app's tab shows the six colors Basecoat uses and its states (Q716). */
    kit: "daisyui" | "basecoat";
    /** The states' colors, made from the background (Q225): each one's name and its CSS, which reads --theme-color-surface. */
    states: { name: string; color: string }[];
  };
  /** Shows these values in the preview, during a gesture, without writing them; a mode's colors in that mode. */
  "theme:show": (values: ThemeValues, mode?: ThemeMode) => void;
  /** Writes these values into theme.css, at the end of a gesture: one version (Q93). */
  /** `own`: the colours also become the project's "Site's own" palette of that mode (Q114). */
  /** `mode`: on a site with Light & dark, the dark mode's colors go to its dark block (Q567). */
  "theme:apply": (values: ThemeValues, own?: boolean, mode?: ThemeMode) => { label: string; files: string[] };
  /** The mode the Theme tab sets, shown in the preview without being kept; null gives the page its own (Q567). */
  "theme:show-mode": (mode: ThemeMode | null) => void;
  /** The open website's palettes, the latest saved first (Q566). */
  "palettes:list": () => SavedPalette[];
  /** Colors the maker edited, kept as one of the website's palettes, first in the list (Q570). */
  "palettes:save": (colors: ThemeValues, name: string) => SavedPalette;
  /** One of the website's palettes edited in place, while it is the one shown (Q570). */
  "palettes:update": (id: string, colors: ThemeValues) => SavedPalette | undefined;
  /** One of the website's palettes renamed by the maker (Q780). */
  "palettes:rename": (id: string, name: string) => SavedPalette | undefined;
  /**
   * One of the website's palettes deleted (Q780); the Theme tab offers it for every palette but the one in
   * use. Its place and its website are given back for Undo.
   */
  "palettes:delete": (id: string) => DeletedPalette | undefined;
  /** A palette just deleted, put back at its place (Q780, Undo); none when another website is open now. */
  "palettes:restore": (deleted: DeletedPalette) => SavedPalette | undefined;
  /** The Content tab (Q148): the project's datasources and their records. */
  "content:list": () => ContentDatasource[];
  /** Deletes a section list no page shows any more (Q211): one version, which the history can undo. */
  "content:delete-datasource": (name: string) => { label: string; files: string[] };
  "content:record": (datasource: string, id: string) => ContentRecord;
  /** Writes one value of a record at once, without a version (Q162); `body` for the text below its fields. */
  "content:set-value": (datasource: string, id: string, field: string, value: unknown) => void;
  /** A record written from an empty form, its id from its title (Q165). */
  "content:add": (datasource: string, values: Record<string, unknown>) => { id: string };
  /** The maker left the record: its version, told to the agent (Q162). */
  "content:leave": () => void;
  "content:duplicate": (datasource: string, id: string) => { id: string };
  "content:delete": (datasource: string, id: string) => void;
  "content:reorder": (datasource: string, ids: string[]) => void;
  "content:rename": (datasource: string, id: string, to: string) => { id: string };
  /** The records the published site collected, read when the maker opens the datasource (Q184). */
  "content:published": (datasource: string) => { records: PublishedRecord[] } | { error: string; reason: string };
  "content:approve": (datasource: string, id: string) => void;
  "content:delete-published": (datasource: string, id: string) => void;
  /** Changes any field of a published record (Q651); a null value clears one. */
  "content:set-published": (datasource: string, id: string, fields: Record<string, unknown>) => void;
  /** Saves the published records as CSV; the file's path, or null when the maker cancelled. */
  "content:csv": (datasource: string) => string | null;
  /** Whether the published site answers with this website's token (Q183). */
  "site:check": () => SiteCheck;
  /** The website's management token, made the first time it is asked for. */
  "site:token": () => string;
  /** A new management token, replacing the old one. */
  "site:new-token": () => string;
  /** Whether the open website keeps a database in the preview: SQL in server/migrations/ or server/seeds/ (Q652). */
  "site:has-database": () => boolean;
  /** The preview's database made again, its migrations then its seeds played (Q636, Q652): what went wrong. */
  "site:reset-database": () => string[];
  /** The open website's Git sync (Q720-Q731, Q736). */
  "git-sync:state": () => GitSyncState;
  /** What connecting this repository would do; refused as connecting would be. */
  "git-sync:check": (request: GitSyncRequest) => GitSyncCheck;
  /** Connects the repository: the project sent to it, or found again in it (Q721). */
  "git-sync:connect": (request: GitSyncRequest) => GitSyncOutcome;
  /** Stops syncing: the repository and the project stay as they are (Q721). */
  "git-sync:disconnect": () => GitSyncState;
  /** The open website's sync at work, or null when it isn't connected. */
  "git-sync:status": () => GitSyncStatus | null;
  /** Sync: checks the repository now, and tries again when stopped (Q725). */
  "git-sync:sync": () => GitSyncStatus | null;
  /** Puts the conflict's notice away. */
  "git-sync:dismiss": () => void;
  /** The repository's branches, by name (Q727). */
  "git-sync:branches": () => string[];
  /** Switches to a branch of the repository, or a new one from the project as it is (Q727); never during a turn. */
  "git-sync:switch": (branch: string) => GitSyncState;
  /** Get mine back (Q737): the project's version before the repository's, restored and sent. */
  "git-sync:mine-back": () => HistoryEntry[];
  /** The media library (Q158, Q168). */
  "media:list": () => MediaItem[];
  /** A small copy of an image of the library, as a data: URL. */
  "media:thumbnail": (path: string) => string | null;
  /** Files dropped from the Finder, by their paths on the disk, added to media/. */
  "media:add-files": (paths: string[]) => { paths: string[] };
  /** Files chosen in a dialog, added to media/; null when none was chosen. */
  "media:choose-files": () => { paths: string[] } | null;
  /** The picker's answer to a media:pick-request: the chosen image's address, or null. */
  "media:picked": (id: number, path: string | null) => void;
  "media:search": (query: string) => { images: MediaFound[]; failed: string[] };
  /** An image found, added to media/ with its credits and this alt text. */
  "media:add-found": (id: string, alt: string) => { path: string };
  /** Written at once; one version when the maker moves on (content:leave). */
  "media:set-alt": (path: string, alt: string) => void;
  "media:delete": (path: string) => void;
  "media:rename": (path: string, name: string) => { path: string };
};

/** One-way messages from the interface to the main process. */
export type Sends = {
  "app:ready": () => void;
  /** A tooltip of the preview's bar, over the page; tip:hide takes it away. */
  "tip:show": (tip: OverTip) => void;
  "tip:hide": () => void;
  /** Where the preview sits in the window, in CSS pixels; null to hide it. */
  /** `area` is the whole of the preview's column, when a device is shown smaller inside it. */
  /** `parked`: the page is not shown (the thumbnails, a zoom) but kept drawn at its place's size, out of sight. */
  "preview:bounds": (rect: Rect | null, device?: DeviceView, area?: Rect, parked?: boolean) => void;
  /** The width, in CSS pixels, the interface needs for the preview's bar to show whole: the window is never narrower. */
  "window:min-width": (width: number) => void;
  /**
   * The thumbnails of the "All pages" view, in CSS pixels, and the screen their
   * pages are laid out on (Q129); null hides them.
   */
  /** `panel`: the screen is the preview's own size, in CSS pixels (Q142). */
  "preview:grid": (
    cells: GridCell[] | null,
    screen?: { width: number; height: number; mobile: boolean; panel?: boolean },
  ) => void;
  /** Shows a gallery block large over the preview while the pointer rests on it (Q109); null hides it. */
  "gallery:peek": (id: string | null) => void;
};

/** One-way messages from the main process to the interface. */
export type Events = {
  "projects:changed": (projects: ListedProject[]) => void;
  /** A project was opened, or null when none is open any more. */
  "project:opened": (project: ProjectInfo | null) => void;
  "preview:state": (state: PreviewState) => void;
  /** The latest catalogue of Spaka's templates was read, and it changed the list (Q250). */
  "templates:changed": () => void;
  /** The pointer is over a page's thumbnail, or left it (Q132). */
  "preview:hover": (route: string | null) => void;
  /** A page's picture in the "All pages" view, as a data URL (Q141). */
  "preview:picture": (picture: { route: string; url: string }) => void;
  /** The preview goes between one page and all of them: the interface zooms (Q133). */
  "preview:zoom": (zoom: PreviewZoom) => void;
  /** The page zoomed to is drawn, out of sight: the zoom may land (Q142). */
  "preview:zoom-ready": (ready: PreviewZoomReady) => void;
  /** The page view was put in its place on screen: what the interface drew under it is covered. */
  "preview:placed": () => void;
  /** A page was deleted from its thumbnail's menu: a note offers to undo it (Q137). */
  "preview:page-deleted": (page: { route: string; name?: string }) => void;
  /** Text to put in the message field, which takes the keyboard ("Ask the agent about it", Q136). */
  "conversation:prefill": (text: string) => void;
  /** A file under data/ or media/ changed: the Content tab reads again. */
  "content:changed": () => void;
  /** A website's packages changed: added, removed or installed from package.json. */
  "packages:changed": (projectId: string) => void;
  /** A website's server modules sent an e-mail in the preview, or the kept ones were cleared (Q660). */
  "outbox:changed": (projectId: string) => void;
  /** A website's secrets changed. */
  "secrets:changed": (projectId: string) => void;
  /** "Replace…" in the preview: the media picker opens, and answers with media:picked (Q159). */
  "media:pick-request": (request: { id: number }) => void;
  "conversation:event": (message: ConversationMessage) => void;
  /** The open website's adaptation changed; `finished` once its last page type is done (Q307). */
  "adaptation:changed": (message: { projectId: string; state: AdaptationState | null; finished?: boolean }) => void;
  /** The websites whose agent waits for the maker's answer changed (Q292). */
  "agent:waiting": (projectIds: string[]) => void;
  "agent:status": (status: AgentStatus) => void;
  "spaka:account": (state: SpakaAccountState) => void;
  "github:account": (state: GitHubAccountState) => void;
  /** The open website's Git sync at work, or null when it has none (Q736). */
  "git-sync:status": (status: GitSyncStatus | null) => void;
  "github:progress": (progress: { projectId: string; step: GitHubPublishStep; done: number; total: number }) => void;
  "spaka:progress": (progress: { projectId: string; step: SpakaPublishStep; done: number; total: number }) => void;
  "history:changed": (message: { projectId: string; entries: HistoryEntry[] }) => void;
  /** The skills changed: added, removed, or written by the agent. */
  "skills:changed": (skills: SkillInfo[]) => void;
  "connectors:changed": (connectors: ConnectorInfo[]) => void;
  "comments:changed": (comments: PageComment[]) => void;
  "settings:changed": (settings: AppSettings) => void;
  /** The settings panel is asked to open at a page, or to open or close (⌘, in the menu). */
  "settings:show": (request: { page?: SettingsPage; toggle?: boolean }) => void;
  /** A menu item or its shortcut (Q335): the interface does what its button does. */
  "menu:command": (command: Command) => void;
  /** The maker's first website is built: the tour opens (Q328, Q336). */
  "tour:start": () => void;
  /** Next or Skip, clicked on the tour's bubble drawn in the page. */
  "tour:action": (action: TourAction) => void;
  "app:update": (state: UpdateState) => void;
  "sandbox:changed": (state: SandboxState) => void;
};

export type InvokeChannel = keyof Invokes;
export type SendChannel = keyof Sends;
export type EventChannel = keyof Events;

/** Channel names the preload lets through, by direction. */
export const channels = {
  invoke: [
    "app:info",
    "app:open-link",
    "app:update-state",
    "app:restart-to-update",
    "sandbox:state",
    "sandbox:check",
    "app:keyring",
    "settings:open",
    "settings:get",
    "settings:set",
    "settings:reveal-projects",
    "projects:reveal",
    "projects:list",
    "projects:create",
    "projects:open",
    "projects:choose-folder",
    "git-sync:opening",
    "git-sync:open",
    "projects:current",
    "projects:close",
    "projects:rename",
    "preview:navigate",
    "preview:reload",
    "preview:snapshot",
    "preview:cover",
    "preview:set-mode",
    "tour:page",
    "tour:seen",
    "welcome:seen",
    "preview:set-view",
    "preview:open-page",
    "preview:page-menu",
    "preview:bar-menu",
    "comments:list",
    "comments:send",
    "comments:discard",
    "conversation:get",
    "conversation:send",
    "conversation:stop",
    "conversation:start-over",
    "conversation:answer",
    "conversation:approve-plan",
    "adaptation:get",
    "adaptation:continue",
    "adaptation:pick",
    "adaptation:remove",
    "adaptation:picture",
    "agent:set-mode",
    "agent:waiting",
    "agent:status",
    "agent:sign-in",
    "agent:cancel-sign-in",
    "agent:open-sign-in-page",
    "agent:set-api-key",
    "agent:set-model",
    "agent:set-effort",
    "agent:set-key",
    "agent:check-accounts",
    "agent:set-vertex-gcloud",
    "agent:chatgpt-sign-in",
    "agent:chatgpt-cancel",
    "agent:chatgpt-sign-out",
    "agent:antigravity-sign-in",
    "agent:antigravity-code",
    "agent:antigravity-cancel",
    "agent:antigravity-sign-out",
    "agent:antigravity-open-page",
    "spaka:account",
    "spaka:sign-in",
    "spaka:cancel-sign-in",
    "spaka:sign-out",
    "spaka:sites",
    "spaka:check-name",
    "spaka:publish",
    "spaka:cancel-publish",
    "spaka:place",
    "github:account",
    "github:connect",
    "github:cancel",
    "github:disconnect",
    "github:check",
    "github:open",
    "github:check-name",
    "github:publish",
    "github:cancel-publish",
    "github:place",
    "github:sites",
    "publish:status",
    "export:choose-folder",
    "export:last",
    "export:choices",
    "projects:set-form-service",
    "export:run",
    "export:host-folder",
    "export:default-folder",
    "export:reveal",
    "export:open-host",
    "projects:set-site-url",
    "projects:set-base-path",
    "packages:list",
    "packages:remove",
    "secrets:list",
    "secrets:set",
    "secrets:remove",
    "secrets:provide",
    "outbox:list",
    "outbox:clear",
    "plugins:state",
    "plugins:act",
    "plugins:set-setting",
    "skills:list",
    "skills:choose-folder",
    "skills:add",
    "skills:remove",
    "connectors:list",
    "connectors:add",
    "connectors:remove",
    "connectors:set-secrets",
    "connectors:approve",
    "connectors:sign-in",
    "history:list",
    "history:restore",
    "history:undo",
    "editing:apply",
    "templates:list",
    "templates:picture",
    "templates:pages",
    "templates:page-picture",
    "templates:import",
    "templates:accept-import",
    "gallery:list",
    "gallery:thumbnail",
    "gallery:add",
    "theme:get",
    "theme:show",
    "theme:apply",
    "theme:show-mode",
    "palettes:list",
    "palettes:save",
    "palettes:update",
    "palettes:rename",
    "palettes:delete",
    "palettes:restore",
    "content:list",
    "content:record",
    "content:set-value",
    "content:add",
    "content:leave",
    "content:duplicate",
    "content:delete",
    "content:delete-datasource",
    "content:reorder",
    "content:rename",
    "content:published",
    "content:approve",
    "content:delete-published",
    "content:set-published",
    "content:csv",
    "site:check",
    "site:token",
    "site:new-token",
    "site:has-database",
    "site:reset-database",
    "git-sync:state",
    "git-sync:check",
    "git-sync:connect",
    "git-sync:disconnect",
    "git-sync:status",
    "git-sync:sync",
    "git-sync:dismiss",
    "git-sync:branches",
    "git-sync:switch",
    "git-sync:mine-back",
    "media:list",
    "media:thumbnail",
    "media:add-files",
    "media:choose-files",
    "media:picked",
    "media:search",
    "media:add-found",
    "media:set-alt",
    "media:delete",
    "media:rename",
  ],
  send: ["app:ready", "preview:bounds", "window:min-width", "preview:grid", "gallery:peek", "tip:show", "tip:hide"],
  events: [
    "projects:changed",
    "project:opened",
    "preview:state",
    "templates:changed",
    "preview:hover",
    "preview:picture",
    "preview:page-deleted",
    "preview:zoom",
    "preview:zoom-ready",
    "preview:placed",
    "conversation:prefill",
    "content:changed",
    "packages:changed",
    "outbox:changed",
    "secrets:changed",
    "media:pick-request",
    "conversation:event",
    "adaptation:changed",
    "agent:waiting",
    "agent:status",
    "spaka:account",
    "git-sync:status",
    "github:account",
    "github:progress",
    "spaka:progress",
    "history:changed",
    "skills:changed",
    "connectors:changed",
    "comments:changed",
    "settings:changed",
    "settings:show",
    "menu:command",
    "tour:start",
    "tour:action",
    "app:update",
    "sandbox:changed",
  ],
} as const satisfies {
  invoke: readonly InvokeChannel[];
  send: readonly SendChannel[];
  events: readonly EventChannel[];
};

/** What the preload puts on `window.spaka`. */
export type Bridge = {
  invoke<C extends InvokeChannel>(
    channel: C,
    ...args: Parameters<Invokes[C]>
  ): Promise<Awaited<ReturnType<Invokes[C]>>>;
  send<C extends SendChannel>(channel: C, ...args: Parameters<Sends[C]>): void;
  /** Returns a function that stops listening. */
  on<C extends EventChannel>(channel: C, listener: Events[C]): () => void;
  /** The path on the disk of a file dropped from the Finder (Q158). */
  pathOf(file: File): string;
};

// ---- The preview's own channel ---------------------------------------------
// Between the main process and the script Spaka runs inside the preview,
// in an isolated world the project's page cannot reach.

/** From the main process to the preview's script. */
export type ToPreview =
  /** A new rendering of the page shown: morph the document into it. `final` once the files are complete. */
  | { type: "render"; html: string; final: boolean }
  /** The theme or the site's stylesheets changed: replace them in place (styles: what Tailwind compiles). */
  | { type: "theme"; css: string; styles?: string }
  /** The mode the Theme tab is setting, shown without being kept; none gives the page back its own (ADR 0017). */
  | { type: "mode"; mode: "light" | "dark" | null }
  /** How the page answers the pointer (Q99), and whether editing waits for the agent (Q91). */
  /** `sideways`: the page is on a phone or a tablet turned on its side, as wide as a larger screen (Q547). */
  | { type: "editor"; mode: PreviewMode; paused: boolean; sideways?: boolean }
  /** The maker's comments, all pages included, so the page can show its own. */
  | { type: "comments"; comments: PageComment[] }
  /** Hides Spaka's own drawings in the page while a capture is taken; answered by "chrome-hidden". */
  | { type: "chrome"; hidden: boolean }
  /** A thumbnail partly scrolled out at the top: its page moves up by this many of its own pixels. */
  | { type: "clip"; top: number }
  /** The tour's veil or bubble over the page (Q337), or none. */
  | { type: "tour"; tour: PageTour | null };

export type TourAction = "next" | "skip";

/**
 * The tour in the page, a native view the interface cannot draw over: the page
 * dimmed while a step points elsewhere, or the step about the page itself,
 * drawn on its first heading or image in view.
 */
export type PageTour =
  | { kind: "veil" }
  | {
      kind: "bubble";
      /**
       * On the page's first heading or image in view, or at its top, pointing up at
       * the interface's Publish button: `x` its middle from the left of the page's area, `width` that area's.
       */
      at: "content" | { x: number; width: number };
      title: string;
      text: string;
      count: string;
      next: string;
      skip: string;
    };

/**
 * Edit: a click selects, a double click edits a text. Comment: a click opens
 * a comment on the element (Q95). Visitor: the page behaves as online.
 */
export type PreviewMode = "edit" | "comment" | "visitor";

/** A comment the maker pins on an element of the preview, for the agent (Q95). */
export type PageComment = {
  id: string;
  /** The page it was written on. */
  route: string;
  /** Where the element comes from, as the trace gives it. */
  file: string;
  line: number;
  at: number;
  /** A short description of the element ("heading “Chez Margot”"), and the start of its HTML. */
  label: string;
  snippet: string;
  text: string;
};

/** From the preview's script to the main process. */
export type FromPreview =
  | { type: "loaded"; path: string; title: string }
  | { type: "rendered"; ms: number }
  | { type: "chrome-hidden" }
  /** The page left visitor mode, and is to be loaded again without what its scripts changed (Q242). */
  | { type: "reload" }
  /** A thumbnail of the "All pages" view was clicked, right-clicked, or the pointer came or left (Q132). */
  | { type: "thumb"; action: "click" | "menu" | "enter" | "leave" }
  /** Next or Skip on the tour's bubble drawn in the page. */
  | { type: "tour"; action: TourAction }
  /** Stop on the pill that says the agent is working (Q391). */
  | { type: "stop" };

/** Calls from the preview's script that get an answer (the edits it asks for). */
export type PreviewInvokes = {
  "preview:edit": (action: EditAction) => { label: string; files: string[] };
  /** `record`: the record the element's trace names, for an image of a list of images (Q356). */
  "preview:edit-info": (file: string, at: number, record?: string) => EditInfo;
  /** Opens the app's media picker over the window (Q159): the chosen image's address, or null. */
  "preview:pick-image": () => string | null;
  /** A block or an image file dragged into the page in another mode: the preview goes to edit mode (Q254). */
  "preview:to-edit": () => void;
  /** Adds a comment, or changes the one with this id. */
  "preview:comment-save": (comment: Omit<PageComment, "id"> & { id?: string }) => PageComment[];
  "preview:comment-remove": (id: string) => PageComment[];
  "preview:comments-send": () => void;
  "preview:comments-discard": () => void;
};
