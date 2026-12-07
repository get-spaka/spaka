import { Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { type AgentStatus, anyAccount, DEFAULT_APP_SETTINGS } from "../../shared/ipc";
import claudeLogo from "../assets/providers/claude-color.svg";
import geminiLogo from "../assets/providers/gemini-color.svg";
import openaiLogo from "../assets/providers/openai.svg";
import vertexLogo from "../assets/providers/vertexai-color.svg";
import { useAgentStatus } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { APP_ICON } from "../lib/icon";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

type Provider = "claude" | "chatgpt" | "openai" | "gemini" | "vertex";
const PROVIDERS: Provider[] = ["claude", "chatgpt", "openai", "gemini", "vertex"];
const LOGOS: Record<Provider, string> = {
  claude: claudeLogo,
  chatgpt: openaiLogo,
  openai: openaiLogo,
  gemini: geminiLogo,
  vertex: vertexLogo,
};

/**
 * Whether the welcome screen shows (Q771): once the settings and the accounts are
 * known, while it was never passed and no account is connected. An account
 * connected anywhere passes it for good.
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
          <div className="mt-auto">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-3 text-primary hover:text-primary"
              data-testid="welcome-skip"
              tip={w.skipTip}
              onClick={() => void spaka.invoke("welcome:seen")}
            >
              {w.skip}
            </Button>
          </div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="drag-region h-13 shrink-0 win:pr-36" />
        <div className="mx-auto w-full max-w-2xl px-10 pt-6 pb-10">
          <h2 className="text-lg font-semibold">{w.connectTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{w.connectText}</p>
          {(status.signInFailed || status.chatgpt.failed) && (
            <p className="mt-3 text-sm text-destructive">{t.signIn.failed}</p>
          )}
          <div className="mt-5 divide-y rounded-xl border">
            {PROVIDERS.map((provider) => (
              <ProviderRow key={provider} provider={provider} status={status} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

function ProviderRow({ provider, status }: { provider: Provider; status: AgentStatus }) {
  const w = t.welcome;
  const name = t.accounts.names[provider];
  const [open, setOpen] = useState(false);
  const waiting =
    (provider === "claude" && status.auth === "signing-in") || (provider === "chatgpt" && status.chatgpt.signingIn);
  const action =
    provider === "claude" || provider === "chatgpt" ? w.signIn : provider === "vertex" ? w.connect : w.useKey;
  const start = () => {
    // ChatGPT has one way in: its sign-in starts at once.
    if (provider === "chatgpt") void spaka.invoke("agent:chatgpt-sign-in");
    else setOpen(true);
  };
  return (
    <div data-testid={`welcome-${provider}`}>
      <div className="flex items-center gap-4 px-4 py-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background">
          <img
            src={LOGOS[provider]}
            alt=""
            draggable={false}
            className={cn("size-6", (provider === "openai" || provider === "chatgpt") && "dark:invert")}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{name}</span>
          <span className="block text-[13px] text-muted-foreground">{w.needs[provider]}</span>
        </span>
        {waiting ? (
          <Waiting provider={provider} status={status} />
        ) : (
          !open && (
            <Button
              size="sm"
              variant="outline"
              data-testid={`welcome-${provider}-open`}
              tip={w.openTip(name)}
              onClick={start}
            >
              {action}
            </Button>
          )
        )}
      </div>
      {open && !waiting && <Choices provider={provider} onClose={() => setOpen(false)} />}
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
function Choices({ provider, onClose }: { provider: Provider; onClose: () => void }) {
  const w = t.welcome;
  const [claudeKey, setClaudeKey] = useState(false);
  let body: ReactNode = null;
  if (provider === "claude")
    body = claudeKey ? (
      <ValueForm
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
          data-testid="welcome-claude-key"
          tip={w.claudeKeyTip}
          onClick={() => setClaudeKey(true)}
        >
          {w.claudeKey}
        </Button>
      </div>
    );
  else if (provider === "openai" || provider === "gemini")
    body = (
      <ValueForm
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
          id="vertex"
          label={w.vertexKey}
          secret
          placeholder={t.settings.agent.keyPlaceholder}
          onSave={(key) => spaka.invoke("agent:set-key", "vertex", key)}
          onCancel={onClose}
        />
        <p className="text-[13px] text-muted-foreground">{w.vertexProject}</p>
        <ValueForm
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
  id,
  label,
  secret = false,
  placeholder,
  link,
  onSave,
  onCancel,
}: {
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
        data-testid={`welcome-${id}-input`}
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
        data-testid={`welcome-${id}-save`}
        tip={t.signIn.saveTip}
      >
        {a.saveKey}
      </Button>
    </form>
  );
}
