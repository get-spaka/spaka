import { Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { type AccountTrouble, type AgentStatus, anyAccount, DEFAULT_APP_SETTINGS } from "../../shared/ipc";
import claudeLogo from "../assets/providers/claude-color.svg";
import geminiLogo from "../assets/providers/gemini-color.svg";
import googleLogo from "../assets/providers/google-color.svg";
import mistralLogo from "../assets/providers/mistral-color.svg";
import openaiLogo from "../assets/providers/openai.svg";
import openrouterLogo from "../assets/providers/openrouter.svg";
import vertexLogo from "../assets/providers/vertexai-color.svg";
import { useAgentStatus } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { APP_ICON } from "../lib/icon";
import { quotaTime } from "../lib/quota";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { AgyCancel, AgySignInDetail, agyBusy, agyFailed, agyLine } from "./AgySignIn";
import { Button } from "./ui/button";

type Provider = "claude" | "chatgpt" | "antigravity" | "openai" | "gemini" | "vertex" | "openrouter" | "mistral";
/** Two lists (Q782): the accounts signed in with a plan, then those on an API key. */
const GROUPS: { id: "plan" | "key"; providers: Provider[] }[] = [
  // Google AI, a Google AI plan through Antigravity (Q803), third.
  { id: "plan", providers: ["claude", "chatgpt", "antigravity"] },
  { id: "key", providers: ["openai", "gemini", "vertex", "openrouter", "mistral"] },
];
const LOGOS: Record<Provider, string> = {
  claude: claudeLogo,
  chatgpt: openaiLogo,
  antigravity: googleLogo,
  openai: openaiLogo,
  gemini: geminiLogo,
  vertex: vertexLogo,
  openrouter: openrouterLogo,
  mistral: mistralLogo,
};

/**
 * Whether the welcome screen shows (Q771): once the settings and the accounts are
 * known, while no account was ever connected. It has no way past it but
 * connecting one, here or anywhere, which passes it for good.
 */
export function useWelcome(): boolean {
  const status = useAgentStatus();
  const [seen, setSeen] = useState<boolean>();
  useEffect(() => {
    let live = true;
    void spaka.invoke("settings:get").then((s) => live && setSeen(s.welcomeSeen));
    const off = spaka.on("settings:changed", (s) => setSeen(s.welcomeSeen ?? DEFAULT_APP_SETTINGS.welcomeSeen));
    return () => {
      live = false;
      off();
    };
  }, []);
  const known = seen !== undefined && status.auth !== "unknown";
  const connected = anyAccount(status);
  useEffect(() => {
    if (known && !seen && connected) void spaka.invoke("welcome:seen");
  }, [known, seen, connected]);
  return known && !seen && !connected;
}

/**
 * The welcome screen at first launch (Q769-Q772, version C): what Spaka does in
 * three steps, beside the AI providers to connect. Each provider's sign-in is its
 * own, as in the settings' Accounts (Q275): Spaka shows no login form of its own.
 */
export function Welcome() {
  const status = useAgentStatus();
  const w = t.welcome;
  return (
    <div data-testid="welcome" className="fixed inset-0 z-50 flex bg-background text-foreground">
      <aside className="flex w-[400px] shrink-0 flex-col border-r bg-sidebar">
        <div className="drag-region h-13 shrink-0" />
        <div className="flex flex-1 flex-col px-10 pt-6 pb-8">
          <img src={APP_ICON} alt="" className="size-12" draggable={false} />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">{w.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{w.intro}</p>
          <ol className="mt-8 space-y-4">
            {w.steps.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    index === 0 ? "bg-primary text-primary-foreground" : "border text-muted-foreground",
                  )}
                >
                  {index + 1}
                </span>
                <span className="space-y-0.5">
                  <span className="block text-sm font-medium">{step.title}</span>
                  <span className="block text-[13px] leading-snug text-muted-foreground">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="drag-region h-13 shrink-0 overlay:pr-controls-4" />
        <div className="mx-auto w-full max-w-2xl px-10 pt-6 pb-10">
          <h2 className="text-lg font-semibold">{w.connectTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{w.connectText}</p>
          {(status.signInFailed || status.chatgpt.failed) && (
            <p className="mt-3 text-sm text-destructive">{t.signIn.failed}</p>
          )}
          {status.antigravity.failed && <p className="mt-3 text-sm text-destructive">{agyFailed(status)}</p>}
          <AccountList status={status} prefix="welcome" className="mt-5" />
        </div>
      </main>
    </div>
  );
}

/**
 * The AI accounts, one row each (Q769), as the welcome screen and the start
 * screen with no working account show them (Q774): an account with trouble
 * first, with what went wrong and its fix.
 */
export function AccountList({
  status,
  prefix,
  className,
  heading: Heading = "h3",
}: {
  status: AgentStatus;
  /** The rows' test ids start with it: "welcome-claude", "accounts-claude". */
  prefix: string;
  className?: string;
  /** The lists' headings, one level under the screen's last one. */
  heading?: "h2" | "h3";
}) {
  const troubled = (p: Provider) =>
    status.trouble?.[p] === "ended" || status.trouble?.[p] === "refused" || status.trouble?.[p] === "quota" ? 0 : 1;
  // The list holding an account with trouble comes first, that account at its top.
  const groups = GROUPS.map((g) => ({
    ...g,
    providers: g.providers
      .filter((p) => p !== "antigravity" || status.antigravity.available)
      .sort((a, b) => troubled(a) - troubled(b)),
  })).sort((a, b) => troubled(a.providers[0]!) - troubled(b.providers[0]!));
  return (
    <div className={cn("space-y-4", className)}>
      {groups.map((group) => (
        <section key={group.id} data-group={group.id} className="space-y-2">
          <Heading className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t.welcome.groups[group.id]}
          </Heading>
          <div className="divide-y overflow-hidden rounded-xl border">
            {group.providers.map((provider) => (
              <ProviderRow
                key={provider}
                provider={provider}
                status={status}
                prefix={prefix}
                trouble={troubled(provider) ? undefined : status.trouble?.[provider]}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ProviderRow({
  provider,
  status,
  prefix,
  trouble,
}: {
  provider: Provider;
  status: AgentStatus;
  prefix: string;
  trouble?: AccountTrouble;
}) {
  const w = t.welcome;
  const tr = t.trouble;
  // Q803: Google AI signed in shows its plan's name, once a session told it ("Google AI Pro").
  const name =
    provider === "antigravity" && status.accounts.antigravity && status.antigravity.plan
      ? status.antigravity.plan
      : t.accounts.names[provider];
  const [open, setOpen] = useState(false);
  const waiting =
    (provider === "claude" && status.auth === "signing-in") || (provider === "chatgpt" && status.chatgpt.signingIn);
  // Google AI's sign-in, and the CLI's download before it, stay in the row (Q805-Q806).
  const agy = provider === "antigravity" && agyBusy(status);
  const quota = trouble === "quota";
  // Vertex AI on gcloud's sign-in is signed in again in a terminal, not here.
  const gcloud = provider === "vertex" && !!status.vertexGcloud && trouble === "ended";
  const action = trouble
    ? trouble === "refused"
      ? tr.replaceKey
      : gcloud
        ? tr.checkAgain
        : tr.signInAgain
    : provider === "claude" || provider === "chatgpt" || provider === "antigravity"
      ? w.signIn
      : provider === "vertex"
        ? w.connect
        : w.useKey;
  const start = () => {
    // ChatGPT has one way in: its sign-in starts at once.
    if (provider === "chatgpt") void spaka.invoke("agent:chatgpt-sign-in");
    // So does Google AI's: its CLI is downloaded first, the first time (Q806).
    else if (provider === "antigravity") void spaka.invoke("agent:antigravity-sign-in");
    else if (gcloud) void spaka.invoke("agent:check-accounts");
    else setOpen(true);
  };
  const remove = () =>
    void (provider === "claude"
      ? spaka.invoke("agent:set-api-key", null)
      : provider !== "chatgpt" && provider !== "antigravity" && spaka.invoke("agent:set-key", provider, null));
  const note = agy
    ? agyLine(status)
    : quota
      ? tr.note.quota(quotaTime(status.antigravity.quotaUntil))
      : trouble
        ? trouble === "refused"
          ? tr.note.refused
          : gcloud
            ? tr.note.endedGcloud
            : tr.note.ended
        : w.needs[provider];
  return (
    <div
      data-testid={`${prefix}-${provider}`}
      data-trouble={trouble}
      className={cn((trouble === "ended" || quota) && "bg-warning-muted", trouble === "refused" && "bg-destructive/5")}
    >
      <div className="flex items-center gap-4 px-4 py-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background">
          <img
            src={LOGOS[provider]}
            alt=""
            draggable={false}
            className={cn(
              "size-6",
              (provider === "openai" || provider === "chatgpt" || provider === "openrouter") && "dark:invert",
            )}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{name}</span>
          <span
            className={cn(
              "block text-[13px]",
              (!trouble || agy) && "text-muted-foreground",
              (trouble === "ended" || quota) && !agy && "text-warning",
              trouble === "refused" && "text-destructive",
            )}
          >
            {note}
          </span>
        </span>
        {waiting ? (
          <Waiting provider={provider} status={status} />
        ) : agy ? (
          <AgyCancel status={status} testid={`${prefix}-antigravity-cancel`} />
        ) : quota ? null : (
          !open && (
            <>
              {trouble === "refused" && (
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid={`${prefix}-${provider}-remove`}
                  tip={tr.removeTip}
                  onClick={remove}
                >
                  {tr.remove}
                </Button>
              )}
              <Button
                size="sm"
                variant={trouble ? "default" : "outline"}
                data-testid={`${prefix}-${provider}-open`}
                tip={
                  trouble === "refused"
                    ? tr.replaceKeyTip
                    : gcloud
                      ? tr.checkAgainTip
                      : trouble
                        ? tr.signInAgainTip(name)
                        : w.openTip(name)
                }
                onClick={start}
              >
                {action}
              </Button>
            </>
          )
        )}
      </div>
      {agy && <AgySignInDetail status={status} prefix={prefix} className="px-4 pb-3.5 pl-[4.5rem]" />}
      {open && !waiting && (
        <Choices provider={provider} prefix={prefix} keyFirst={trouble === "refused"} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

/** A sign-in under way in the browser: the page to open again, and Cancel. */
function Waiting({ provider, status }: { provider: Provider; status: AgentStatus }) {
  return (
    <span className="flex items-center gap-2">
      <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label={t.signIn.waiting} />
      {provider === "claude" && status.signInUrl && (
        <Button
          size="sm"
          variant="outline"
          tip={t.signIn.openLinkTip}
          onClick={() => void spaka.invoke("agent:open-sign-in-page")}
        >
          {t.signIn.openLink}
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        tip={t.signIn.cancelTip}
        onClick={() => void spaka.invoke(provider === "chatgpt" ? "agent:chatgpt-cancel" : "agent:cancel-sign-in")}
      >
        {t.signIn.cancel}
      </Button>
    </span>
  );
}

/** What a provider asks for, under its row: Claude's three ways in, a key, or Vertex AI's key or project. */
function Choices({
  provider,
  prefix,
  keyFirst = false,
  onClose,
}: {
  provider: Provider;
  prefix: string;
  /** A refused key: Claude's key form opens at once. */
  keyFirst?: boolean;
  onClose: () => void;
}) {
  const w = t.welcome;
  const [claudeKey, setClaudeKey] = useState(keyFirst);
  let body: ReactNode = null;
  if (provider === "claude")
    body = claudeKey ? (
      <ValueForm
        prefix={prefix}
        id="claude"
        label={t.settings.agent.apiKey}
        secret
        placeholder={t.signIn.keyPlaceholders.claude}
        onSave={(key) => spaka.invoke("agent:set-api-key", key)}
        onCancel={() => setClaudeKey(false)}
      />
    ) : (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" tip={w.claudePlanTip} onClick={() => void spaka.invoke("agent:sign-in", "claudeai")}>
          {w.claudePlan}
        </Button>
        <Button
          size="sm"
          variant="outline"
          tip={w.claudeConsoleTip}
          onClick={() => void spaka.invoke("agent:sign-in", "console")}
        >
          {w.claudeConsole}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid={`${prefix}-claude-key`}
          tip={w.claudeKeyTip}
          onClick={() => setClaudeKey(true)}
        >
          {w.claudeKey}
        </Button>
      </div>
    );
  else if (provider === "openai" || provider === "gemini" || provider === "openrouter" || provider === "mistral")
    body = (
      <ValueForm
        prefix={prefix}
        id={provider}
        label={t.settings.agent[`${provider}Key`]}
        secret
        placeholder={t.signIn.keyPlaceholders[provider]}
        link={w.keyLinks[provider]}
        onSave={(key) => spaka.invoke("agent:set-key", provider, key)}
        onCancel={onClose}
      />
    );
  else if (provider === "vertex")
    body = (
      <div className="space-y-3">
        <ValueForm
          prefix={prefix}
          id="vertex"
          label={w.vertexKey}
          secret
          placeholder={t.settings.agent.keyPlaceholder}
          onSave={(key) => spaka.invoke("agent:set-key", "vertex", key)}
          onCancel={onClose}
        />
        <p className="text-[13px] text-muted-foreground">{w.vertexProject}</p>
        <ValueForm
          prefix={prefix}
          id="vertex-project"
          label={t.settings.agent.vertexGcloud}
          placeholder={t.settings.agent.projectPlaceholder}
          onSave={(project) => spaka.invoke("agent:set-vertex-gcloud", project.trim())}
        />
      </div>
    );
  return <div className="px-4 pb-4 pl-[4.5rem]">{body}</div>;
}

/** A key or a project to paste, saved by the provider's own call. */
function ValueForm({
  prefix,
  id,
  label,
  secret = false,
  placeholder,
  link,
  onSave,
  onCancel,
}: {
  prefix: string;
  id: string;
  label: string;
  secret?: boolean;
  placeholder: string;
  link?: string;
  onSave: (value: string) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const w = t.welcome;
  const a = t.settings.agent;
  const [value, setValue] = useState("");
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) void onSave(value).then(() => setValue(""));
      }}
    >
      <input
        type={secret ? "password" : "text"}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        data-testid={`${prefix}-${id}-input`}
        className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono text-xs outline-none focus:ring-[3px] focus:ring-ring/30"
      />
      {link && (
        <Button
          size="sm"
          variant="ghost"
          type="button"
          tip={w.getKeyTip}
          onClick={() => void spaka.invoke("app:open-link", link)}
        >
          {w.getKey}
        </Button>
      )}
      {onCancel && (
        <Button size="sm" variant="ghost" type="button" tip={a.cancelTip} onClick={onCancel}>
          {a.cancel}
        </Button>
      )}
      <Button
        size="sm"
        type="submit"
        disabled={!value.trim()}
        data-testid={`${prefix}-${id}-save`}
        tip={t.signIn.saveTip}
      >
        {a.saveKey}
      </Button>
    </form>
  );
}
