// The settings (Q116–Q119), after macOS System Settings, in a panel over
// Spaka's window (Q123): a sidebar with a close button, a search field, the
// maker's Spaka account (Q581) and a colored icon per category; on the right, the
// category's page in grouped rows. Only what applies to every website is here;
// a website's own settings open from the website (Q118). Escape, ⌘, or a click
// outside closes it.
import {
  BookOpen,
  Info,
  Loader2,
  LockKeyhole,
  type LucideIcon,
  Plug,
  Search,
  Shield,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type AgentStatus,
  APPEARANCES,
  type Appearance,
  type KeyAccount,
  OUTPUT_STYLES,
  type OutputStyle,
  REPLY_STYLES,
  type ReplyStyle,
  SETTINGS_PAGES,
  type SettingsPage,
  TEXT_SIZES,
  type TextSize,
  usableModel,
} from "../../shared/ipc";
import { COMPONENTS, SPAKA_SITE } from "../../shared/open-source";
import { searchSettings } from "../../shared/settings-search";
import { AgyCancel, AgySignInDetail, agyBusy, agyFailed, agyLine } from "../components/AgySignIn";
import { Button } from "../components/ui/button";
import { Tip } from "../components/ui/tip";
import {
  useAgentStatus,
  useAppInfo,
  useAppSettings,
  useConnectors,
  useProjects,
  useSkills,
  useSpakaAccount,
  useUpdate,
} from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { CLOSE_BUTTON, CLOSE_CROSS, TILES } from "../lib/colors";
import { APP_ICON } from "../lib/icon";
import { quotaTime } from "../lib/quota";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { AccountOrder } from "./AccountOrder";
import { ConnectorList, SkillList } from "./lists";
import { ImageModelRow, ModelRows, NamingRow } from "./model";
import { SpakaAccountButton, SpakaPage } from "./SpakaPage";
import { Group, Highlighted, inputClass, Push, Row, Segmented, Switch } from "./ui";

const ICONS: Record<Exclude<SettingsPage, "spaka">, { icon: LucideIcon; color: string }> = {
  general: { icon: SlidersHorizontal, color: TILES.general },
  agent: { icon: UserRound, color: TILES.agent },
  skills: { icon: BookOpen, color: TILES.skills },
  connectors: { icon: Plug, color: TILES.connectors },
  privacy: { icon: Shield, color: TILES.privacy },
  about: { icon: Info, color: TILES.about },
};

export function SettingsPanel({
  page,
  onPage,
  onClose,
}: {
  page: SettingsPage;
  onPage: (page: SettingsPage) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  // The search field has the keyboard, as in System Settings, and not the message field under the panel.
  const searchField = useRef<HTMLInputElement>(null);
  useEffect(() => searchField.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const found = useMemo(() => searchSettings(query), [query]);
  const pages = found ? SETTINGS_PAGES.filter((p) => found.some((e) => e.page === p)) : [...SETTINGS_PAGES];
  const shown = found && !pages.includes(page) ? pages[0] : page;
  const highlighted = useMemo(() => new Set(found?.map((e) => e.id) ?? []), [found]);
  const account = useSpakaAccount();
  const setPage = (next: SettingsPage) => onPage(next);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a click outside is for the pointer; Escape and the close button do the same from the keyboard
    <div
      className="no-drag absolute inset-0 z-30 flex items-center justify-center bg-scrim p-6"
      data-testid="settings-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.settings.title}
        data-testid="settings"
        className="flex h-full max-h-[780px] w-full max-w-[1100px] overflow-hidden rounded-xl border border-border text-[13px] text-foreground shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <nav
          aria-label={t.settings.title}
          className="flex w-[232px] shrink-0 flex-col gap-3 border-r border-border bg-panel-nav px-2.5 pb-3"
        >
          <div className="flex h-11 shrink-0 items-center px-1.5">
            <Tip text={t.settings.close}>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.settings.close}
                data-testid="settings-close"
                className={cn(
                  "group flex size-3.5 items-center justify-center rounded-full ring-1 ring-inset",
                  CLOSE_BUTTON,
                )}
              >
                <X className={cn("size-2.5 opacity-0 group-hover:opacity-100", CLOSE_CROSS)} strokeWidth={3} />
              </button>
            </Tip>
          </div>
          <label className="flex h-7 items-center gap-1.5 rounded-[7px] bg-foreground/[0.08] px-2 text-muted-foreground">
            <Search className="size-3.5 shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder={t.settings.search}
              aria-label={t.settings.searchLabel}
              data-testid="settings-search"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                // Escape empties the search first, then closes the settings.
                if (event.key === "Escape" && query) {
                  event.stopPropagation();
                  setQuery("");
                }
              }}
              className="w-full min-w-0 bg-transparent text-foreground outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <Tip text={t.gallery.clearSearch}>
                <button type="button" aria-label={t.gallery.clearSearch} onClick={() => setQuery("")}>
                  <X className="size-3.5" />
                </button>
              </Tip>
            )}
          </label>
          <SpakaAccountButton state={account} current={shown === "spaka"} onClick={() => setPage("spaka")} />
          <div className="flex flex-col gap-0.5">
            {pages
              .filter((p) => p !== "spaka")
              .map((p) => {
                const { icon: Icon, color } = ICONS[p];
                return (
                  <Tip key={p} text={t.settings.pageTips[p]} side="right">
                    <button
                      type="button"
                      data-testid={`settings-page-${p}`}
                      aria-current={p === shown ? "page" : undefined}
                      onClick={() => {
                        setPage(p);
                      }}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[7px] px-2 py-[5px] text-left",
                        p === shown ? "bg-primary text-primary-foreground" : "hover:bg-foreground/[0.06]",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn("flex size-[22px] shrink-0 items-center justify-center rounded-md", color)}
                      >
                        <Icon className="size-3.5" strokeWidth={2.2} />
                      </span>
                      {t.settings.pages[p]}
                    </button>
                  </Tip>
                );
              })}
            {found && pages.length === 0 && (
              <p className="px-2 py-1 text-[11px] text-muted-foreground" data-testid="settings-none">
                {t.settings.noMatch(query.trim())}
              </p>
            )}
          </div>
        </nav>

        <main className="flex min-w-0 flex-1 flex-col bg-panel">
          <header className="flex h-[52px] shrink-0 items-center border-b border-border px-6">
            <h1 className="text-[15px] font-semibold" data-testid="settings-title">
              {shown ? t.settings.pages[shown] : t.settings.title}
            </h1>
          </header>
          <div className="flex-1 overflow-y-auto">
            <Highlighted.Provider value={highlighted}>
              <div className="mx-auto flex max-w-[720px] flex-col gap-5 px-7 py-5" data-testid={`settings-${shown}`}>
                {shown === "spaka" && <SpakaPage state={account} />}
                {shown === "general" && <GeneralPage />}
                {shown === "agent" && <AgentPage />}
                {shown === "skills" && <SkillsPage />}
                {shown === "connectors" && <ConnectorsPage />}
                {shown === "privacy" && <PrivacyPage />}
                {shown === "about" && <AboutPage />}
              </div>
            </Highlighted.Provider>
          </div>
        </main>
      </div>
    </div>
  );
}

/** The agent's connected accounts. */
function accountLine(status: AgentStatus): string {
  if (status.auth === "unknown") return t.settings.account.checking;
  const names = [
    ...(status.auth === "signed-in" ? [t.accounts.names.claude] : []),
    ...(["chatgpt", "antigravity", "openai", "gemini", "vertex", "openrouter", "mistral"] as const)
      .filter((a) => status.accounts[a])
      .map((a) => t.accounts.names[a]),
  ];
  return names.length ? t.settings.account.connected(names) : t.settings.account.none;
}

/** A category's picture and a sentence, at the top of its page. */
function Intro({ page, text }: { page: Exclude<SettingsPage, "spaka">; text: string }) {
  const { icon: Icon, color } = ICONS[page];
  return (
    <section className="flex flex-col items-center gap-1.5 text-center">
      <span aria-hidden="true" className={cn("flex size-12 items-center justify-center rounded-[13px]", color)}>
        <Icon className="size-6" strokeWidth={2} />
      </span>
      <h2 className="text-[15px] font-semibold">{t.settings.pages[page]}</h2>
      <p className="max-w-[440px] leading-snug text-muted-foreground">{text}</p>
    </section>
  );
}

function GeneralPage() {
  const info = useAppInfo();
  const settings = useAppSettings();
  const g = t.settings.general;
  return (
    <>
      <Group title={g.websites} caption={g.folderHelp}>
        <Row
          id="folder"
          label={g.folder}
          detail={
            <Tip text={info?.projectsDir ?? ""}>
              <span className="block truncate font-mono" data-testid="projects-dir">
                {info?.projectsDir}
              </span>
            </Tip>
          }
        >
          <Push
            testid="reveal-projects"
            tip={g.revealTip}
            onClick={() => void spaka.invoke("settings:reveal-projects")}
          >
            {g.reveal}
          </Push>
        </Row>
      </Group>
      <Group title={g.interface}>
        <Row id="appearance" label={g.appearance} detail={g.appearanceHelp}>
          <Segmented<Appearance>
            testid="appearance"
            label={g.appearance}
            value={settings.appearance}
            options={APPEARANCES.map((value) => ({ value, label: g.appearances[value], tip: g.appearanceTips[value] }))}
            onChange={(appearance) => void spaka.invoke("settings:set", { appearance })}
          />
        </Row>
        <Row id="text-size" label={g.textSize} detail={g.textSizeHelp}>
          <Segmented<TextSize>
            testid="text-size"
            label={g.textSize}
            value={settings.textSize}
            options={TEXT_SIZES.map((value) => ({ value, label: g.textSizes[value], tip: g.textSizeTips[value] }))}
            onChange={(textSize) => void spaka.invoke("settings:set", { textSize })}
          />
        </Row>
        <Row id="output-style" label={g.outputStyle} detail={g.outputStyleHelp[settings.outputStyle]}>
          <Segmented<OutputStyle>
            testid="output-style"
            label={g.outputStyle}
            value={settings.outputStyle}
            options={OUTPUT_STYLES.map((value) => ({
              value,
              label: g.outputStyles[value],
              tip: g.outputStyleTips[value],
            }))}
            onChange={(outputStyle) => void spaka.invoke("settings:set", { outputStyle })}
          />
        </Row>
        <Row id="notify" label={g.notify} detail={g.notifyHelp}>
          <Switch
            testid="notify-switch"
            label={g.notify}
            checked={settings.notifyDone}
            onChange={(notifyDone) => void spaka.invoke("settings:set", { notifyDone })}
          />
        </Row>
      </Group>
    </>
  );
}

function AgentPage() {
  const status = useAgentStatus();
  const settings = useAppSettings();
  const [keyring, setKeyring] = useState<boolean>();
  useEffect(() => {
    void spaka.invoke("app:keyring").then(setKeyring);
  }, []);
  const a = t.settings.agent;
  const signedIn = status.auth === "signed-in";
  const how = t.settings.account.method(status.method);
  return (
    <>
      <Intro page="agent" text={a.intro} />
      {keyring === false && (
        // Linux without a keyring: the keys are kept all the same, by Spaka's own key (Q820).
        <p
          data-testid="no-keyring"
          role="note"
          className="flex gap-2.5 rounded-lg border border-warning/40 bg-warning-muted px-3 py-2.5 leading-snug"
        >
          <LockKeyhole aria-hidden="true" className="mt-px size-4 shrink-0 text-warning" />
          <span>{a.noKeyring}</span>
        </p>
      )}
      <AccountOrder status={status} order={settings.accountOrder} />
      <Group title={a.claude}>
        <Row
          id="account"
          label={signedIn ? a.signedInAs(how) : status.auth === "signed-out" ? a.signedOut : accountLine(status)}
          detail={
            signedIn
              ? a.passwordNote
              : status.auth === "signed-out"
                ? a.signedOutHelp
                : status.auth === "signing-in"
                  ? a.waiting
                  : undefined
          }
        >
          {status.auth === "signed-out" && (
            <Push
              testid="claude-sign-in"
              tip={a.signInClaudeTip}
              onClick={() => void spaka.invoke("agent:sign-in", "claudeai")}
            >
              {a.signIn}
            </Push>
          )}
          {status.auth === "signing-in" && (
            <Push tip={a.cancelSignInTip} onClick={() => void spaka.invoke("agent:cancel-sign-in")}>
              {a.cancel}
            </Push>
          )}
        </Row>
        <KeyRow
          id="api-key"
          label={a.apiKey}
          kept={status.hasApiKey}
          keptText={a.apiKeyKept}
          noneText={a.apiKeyNone}
          onSave={(key) => spaka.invoke("agent:set-api-key", key)}
        />
      </Group>
      <Group title={a.chatgpt}>
        <Row
          id="chatgpt"
          label={a.chatgpt}
          detail={
            status.accounts.chatgpt
              ? a.chatgptOn
              : status.chatgpt.signingIn
                ? a.waiting
                : status.chatgpt.failed
                  ? a.chatgptFailed
                  : a.chatgptOff
          }
        >
          {status.accounts.chatgpt ? (
            <Push
              testid="chatgpt-sign-out"
              tip={a.signOutChatgptTip}
              onClick={() => void spaka.invoke("agent:chatgpt-sign-out")}
            >
              {a.signOut}
            </Push>
          ) : status.chatgpt.signingIn ? (
            <span className="flex items-center gap-2">
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
              <Push tip={a.cancelSignInTip} onClick={() => void spaka.invoke("agent:chatgpt-cancel")}>
                {a.cancel}
              </Push>
            </span>
          ) : (
            <Push
              testid="chatgpt-sign-in"
              tip={a.signInChatgptTip}
              onClick={() => void spaka.invoke("agent:chatgpt-sign-in")}
            >
              {a.signIn}
            </Push>
          )}
        </Row>
      </Group>
      {status.antigravity.available && <AntigravityGroup status={status} />}
      <Group title={a.keys}>
        {/* Each with the page where its key is made (Q783). */}
        {(["openai", "gemini", "openrouter", "mistral"] as const).map((account) => (
          <KeyRow
            key={account}
            id={`${account}-key`}
            label={a[`${account}Key`]}
            kept={status.accounts[account]}
            keptText={a[`${account}Kept`]}
            noneText={a[`${account}None`]}
            link={t.welcome.keyLinks[account]}
            onSave={(key) => spaka.invoke("agent:set-key", account as KeyAccount, key)}
          />
        ))}
      </Group>
      <Group title={a.vertex} caption={a.vertexHelp} testid="settings-vertex">
        <KeyRow
          id="vertex-key"
          label={a.vertexKey}
          kept={status.accounts.vertex && !status.vertexGcloud}
          keptText={a.vertexKept}
          noneText={a.vertexNone}
          onSave={(key) => spaka.invoke("agent:set-key", "vertex", key)}
        />
        <GcloudRow gcloud={status.vertexGcloud} />
      </Group>
      <Group title={t.settings.agent.forNew} caption={t.settings.agent.forNewHelp} testid="settings-new-websites">
        <ModelRows
          idPrefix="new"
          models={status.models}
          // What a new website gets: the settings' model, or a connected account's (Q275).
          model={usableModel(status, settings.newModel)}
          effort={settings.newEffort}
          onChange={(next) =>
            void spaka.invoke("settings:set", {
              ...(next.model ? { newModel: next.model } : {}),
              ...(next.effort ? { newEffort: next.effort } : {}),
            })
          }
        />
        <NamingRow
          models={status.models}
          value={settings.namingModel}
          onChange={(namingModel) => void spaka.invoke("settings:set", { namingModel })}
        />
        <ImageModelRow
          accounts={status.accounts}
          value={settings.imageModel}
          onChange={(imageModel) => void spaka.invoke("settings:set", { imageModel })}
        />
      </Group>
      <Group title={t.settings.agent.replies} caption={t.settings.agent.replyStyleNote}>
        <Row
          id="reply-style"
          label={t.settings.agent.replyStyle}
          detail={t.settings.agent.replyStyleHelp[settings.replyStyle]}
        >
          <Segmented<ReplyStyle>
            testid="reply-style"
            label={t.settings.agent.replyStyle}
            value={settings.replyStyle}
            options={REPLY_STYLES.map((value) => ({
              value,
              label: t.settings.agent.replyStyles[value],
              tip: t.settings.agent.replyStyleTips[value],
            }))}
            onChange={(replyStyle) => void spaka.invoke("settings:set", { replyStyle })}
          />
        </Row>
      </Group>
    </>
  );
}

/**
 * Google AI's section (Q804, version A): the plan and Sign out, then Spaka's copy
 * of the CLI; signed out, Sign in, with its sign-in and the CLI's download in the
 * row (Q805-Q806).
 */
function AntigravityGroup({ status }: { status: AgentStatus }) {
  const a = t.settings.agent;
  const agy = status.antigravity;
  const on = status.accounts.antigravity;
  const busy = agyBusy(status);
  // Signed in, its trouble said in its row: the bar over the message box offers to sign in again.
  const trouble = on ? status.trouble?.antigravity : undefined;
  const troubleLine =
    trouble === "quota"
      ? t.trouble.note.quota(quotaTime(agy.quotaUntil))
      : trouble === "ended"
        ? t.trouble.note.ended
        : undefined;
  return (
    <Group title={a.antigravity} testid="settings-antigravity">
      <Row
        id="antigravity"
        label={on ? (agy.plan ?? a.antigravityPlan) : a.antigravity}
        detail={
          busy
            ? agyLine(status)
            : on
              ? (troubleLine ?? a.antigravityOn)
              : agy.failed
                ? agyFailed(status)
                : a.antigravityOff
        }
      >
        {/* A sign-in under way, signed in or not (signing in again after it ended), can be cancelled. */}
        {busy ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
            <AgyCancel status={status} testid="antigravity-cancel" />
          </span>
        ) : on ? (
          <span className="flex items-center gap-2">
            {trouble === "ended" && (
              <Push
                testid="antigravity-sign-in-again"
                tip={t.trouble.signInAgainTip(t.accounts.names.antigravity)}
                onClick={() => void spaka.invoke("agent:antigravity-sign-in")}
              >
                {t.trouble.signInAgain}
              </Push>
            )}
            <Push
              testid="antigravity-sign-out"
              tip={a.signOutAntigravityTip}
              onClick={() => void spaka.invoke("agent:antigravity-sign-out")}
            >
              {a.signOut}
            </Push>
          </span>
        ) : (
          <Push
            testid="antigravity-sign-in"
            tip={a.signInAntigravityTip}
            onClick={() => void spaka.invoke("agent:antigravity-sign-in")}
          >
            {a.signIn}
          </Push>
        )}
      </Row>
      {busy && <AgySignInDetail status={status} prefix="settings" className="px-3 pb-2.5" />}
      <Row
        id="antigravity-cli"
        label={a.antigravityCli(agy.version)}
        detail={on ? a.antigravityCliOn : a.antigravityCliOff}
      />
    </Group>
  );
}

/** An API key kept for an account: its state, and a field to paste one or a button to remove it. */
function KeyRow({
  id,
  label,
  kept,
  keptText,
  noneText,
  link,
  onSave,
}: {
  id: string;
  label: string;
  kept: boolean;
  keptText: string;
  noneText: string;
  /** The provider's page where a key is made. */
  link?: string;
  onSave: (key: string | null) => Promise<unknown>;
}) {
  const a = t.settings.agent;
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const close = () => {
    setKey("");
    setOpen(false);
  };
  return (
    <>
      <Row id={id} label={label} detail={kept ? keptText : noneText}>
        {kept ? (
          <Push testid={`${id}-remove`} tip={a.removeKeyTip} onClick={() => void onSave(null)}>
            {a.removeKey}
          </Push>
        ) : (
          !open && (
            <span className="flex items-center gap-2">
              {link && (
                <Push
                  testid={`${id}-get`}
                  tip={t.welcome.getKeyTip}
                  onClick={() => void spaka.invoke("app:open-link", link)}
                >
                  {t.welcome.getKey}
                </Push>
              )}
              <Push testid={`${id}-use`} tip={a.useKeyTip} onClick={() => setOpen(true)}>
                {a.useKey}
              </Push>
            </span>
          )
        )}
      </Row>
      {open && !kept && (
        <form
          className="flex items-center gap-2 px-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (key.trim()) void onSave(key).then(close);
          }}
        >
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder={a.keyPlaceholder}
            aria-label={label}
            className={cn(inputClass, "flex-1")}
            data-testid={`${id}-input`}
          />
          <Push tip={a.cancelTip} onClick={close}>
            {a.cancel}
          </Push>
          <Push type="submit" primary disabled={!key.trim()} tip={a.saveKeyTip}>
            {a.saveKey}
          </Push>
        </form>
      )}
    </>
  );
}

/** Vertex AI on the Google Cloud sign-in made with gcloud: the project it uses, or a field to give one (Q280). */
function GcloudRow({ gcloud }: { gcloud: AgentStatus["vertexGcloud"] }) {
  const a = t.settings.agent;
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState("");
  const close = () => {
    setProject("");
    setOpen(false);
  };
  return (
    <>
      <Row
        id="vertex-gcloud"
        label={a.vertexGcloud}
        detail={
          gcloud
            ? gcloud.signedIn
              ? a.vertexGcloudOn(gcloud.project)
              : a.vertexGcloudWaiting(gcloud.project)
            : a.vertexGcloudOff
        }
      >
        {gcloud ? (
          <Push
            testid="vertex-gcloud-stop"
            tip={a.stopProjectTip}
            onClick={() => void spaka.invoke("agent:set-vertex-gcloud", null)}
          >
            {a.stopProject}
          </Push>
        ) : (
          !open && (
            <Push testid="vertex-gcloud-use" tip={a.useProjectTip} onClick={() => setOpen(true)}>
              {a.useProject}
            </Push>
          )
        )}
      </Row>
      {open && !gcloud && (
        <form
          className="flex items-center gap-2 px-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (project.trim()) void spaka.invoke("agent:set-vertex-gcloud", project.trim()).then(close);
          }}
        >
          <input
            autoComplete="off"
            spellCheck={false}
            value={project}
            onChange={(event) => setProject(event.target.value)}
            placeholder={a.projectPlaceholder}
            aria-label={a.vertexGcloud}
            className={cn(inputClass, "flex-1")}
            data-testid="vertex-gcloud-input"
          />
          <Push tip={a.cancelTip} onClick={close}>
            {a.cancel}
          </Push>
          <Push type="submit" primary disabled={!project.trim()} tip={a.saveProjectTip}>
            {a.saveKey}
          </Push>
        </form>
      )}
    </>
  );
}

function SkillsPage() {
  const { current } = useProjects();
  const skills = useSkills(current?.id);
  return (
    <>
      <Intro page="skills" text={t.skills.intro} />
      <SkillList
        origin="app"
        title={t.settings.skills.app}
        skills={skills.filter((s) => s.origin === "app")}
        caption={t.settings.skills.siteHelp}
      />
    </>
  );
}

function ConnectorsPage() {
  const { current } = useProjects();
  const connectors = useConnectors(current?.id);
  return (
    <>
      <Intro page="connectors" text={t.connectors.intro} />
      <ConnectorList
        scope="app"
        title={t.settings.connectors.app}
        connectors={connectors.filter((c) => c.scope === "app")}
        caption={t.settings.connectors.siteHelp}
      />
    </>
  );
}

function PrivacyPage() {
  const settings = useAppSettings();
  const info = useAppInfo();
  return (
    <Group
      caption={
        <>
          <p>{t.settings.privacy.statisticsHelp}</p>
          <ul className="mt-1 list-disc pl-4" data-testid="statistics-events">
            {t.settings.privacy.events.map((event) => (
              <li key={event}>{event}</li>
            ))}
          </ul>
          <p className="mt-1">{t.settings.privacy.never}</p>
          {info && !info.sendsStatistics && <p className="mt-1">{t.settings.privacy.notYet}</p>}
        </>
      }
    >
      <Row id="statistics" label={t.settings.privacy.statistics}>
        <Switch
          testid="statistics-switch"
          label={t.settings.privacy.statistics}
          checked={settings.statistics}
          onChange={(statistics) => void spaka.invoke("settings:set", { statistics })}
        />
      </Row>
    </Group>
  );
}

function AboutPage() {
  const info = useAppInfo();
  const update = useUpdate();
  return (
    <section className="flex flex-col items-center gap-2 py-6 text-center" data-setting="version">
      <img src={APP_ICON} alt="" className="size-24" draggable={false} data-testid="about-icon" />
      <h2 className="text-lg font-semibold">{t.app.name}</h2>
      {info && (
        <>
          <p data-testid="about-version">{t.settings.about.version(info.version)}</p>
          {update.state !== "idle" && (
            <p data-testid="about-update" className="text-xs text-muted-foreground">
              {update.state === "ready"
                ? t.settings.about.updateReady(update.version)
                : t.settings.about.updating(update.version)}
            </p>
          )}
          <p className="text-muted-foreground">{t.settings.about.licence}</p>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-primary underline-offset-4 hover:bg-transparent hover:underline"
            tip={t.settings.about.siteTip}
            onClick={() => void spaka.invoke("app:open-link", SPAKA_SITE)}
            data-testid="about-site"
          >
            {t.settings.about.site}
          </Button>
          <div className="mt-4 w-full max-w-md" data-testid="about-components">
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{t.settings.about.madeWith}</h3>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-left text-xs">
              {COMPONENTS.map((c) => (
                <li key={c.name} className="flex justify-between gap-2">
                  <span>{c.name}</span>
                  <span className="text-muted-foreground">{c.licence}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            {t.settings.about.built(info.versions.electron, info.versions.chromium, info.versions.node)}
          </p>
        </>
      )}
    </section>
  );
}
