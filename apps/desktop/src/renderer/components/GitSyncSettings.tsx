// The Git sync group of a website's settings (Q736), between its published
// website and its advanced settings: a repository's address, checked, then
// connected with the project sent to it (Q721); with the maker's own git, or
// else Spaka's, over HTTPS with an access token or the GitHub connection
// (Q722). Once connected: the address, the branch, the state, and Disconnect.
import { Check, Ellipsis, GitBranch, Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { GitSyncCheck, GitSyncOutcome, GitSyncRequest, GitSyncState } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Group, Push } from "../settings/ui";
import { ago } from "./PublishParts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Tip } from "./ui/tip";

const g = t.site.gitSync;
const field =
  "min-w-0 flex-1 rounded-md border border-input bg-card px-2 py-1 text-[13px] outline-none focus:border-ring disabled:opacity-60";

/** Made again for each website: the settings dialog gives it the website's id as its key. */
export function GitSyncSettings() {
  const [state, setState] = useState<GitSyncState>();
  const [outcome, setOutcome] = useState<GitSyncOutcome>();
  useEffect(() => {
    void spaka.invoke("git-sync:state").then(setState);
  }, []);
  if (!state) return null;
  return state.connected ? (
    <Connected
      state={state}
      outcome={outcome}
      onDisconnected={(next) => {
        setOutcome(undefined);
        setState(next);
      }}
    />
  ) : (
    <Connect
      state={state}
      onConnected={async (done) => {
        setOutcome(done);
        setState(await spaka.invoke("git-sync:state"));
      }}
    />
  );
}

function Connect({
  state,
  onConnected,
}: {
  state: Extract<GitSyncState, { connected: false }>;
  onConnected: (outcome: GitSyncOutcome) => void;
}) {
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState("main");
  const [token, setToken] = useState("");
  const [github, setGithub] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [checked, setChecked] = useState<GitSyncCheck>();
  const [busy, setBusy] = useState<"checking" | "sending">();
  const [error, setError] = useState<string>();
  // Without git on this computer, Spaka's own works over HTTPS, signed in by a token or the GitHub connection (Q722).
  const own = !state.git;
  const onGitHub = /^https:\/\/github\.com\//i.test(url.trim());
  const askWho = own || (checked && !checked.maker);

  const request = (): GitSyncRequest => ({
    url: url.trim(),
    branch: branch.trim() || "main",
    ...(own && github && onGitHub ? { github: true } : {}),
    ...(own && !(github && onGitHub) && token.trim() ? { token: token.trim() } : {}),
    ...(askWho && name.trim() && email.trim() ? { maker: { name: name.trim(), email: email.trim() } } : {}),
  });
  const check = async () => {
    setError(undefined);
    setBusy("checking");
    try {
      setChecked(await spaka.invoke("git-sync:check", request()));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(undefined);
    }
  };
  const send = async () => {
    setError(undefined);
    setBusy("sending");
    try {
      onConnected(await spaka.invoke("git-sync:connect", request()));
    } catch (e) {
      setError(messageOf(e));
      setBusy(undefined);
    }
  };
  const reset = () => {
    setChecked(undefined);
    setError(undefined);
  };

  if (busy === "sending")
    return (
      <Group title={g.title} caption={g.never} testid="git-sync">
        <div data-testid="git-sync-sending" className="flex items-center gap-2 px-3 py-3">
          <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
          {g.sending}
        </div>
      </Group>
    );

  const address = (
    <form
      className="flex items-center gap-2 px-3 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (own) void send();
        else if (checked) void send();
        else void check();
      }}
    >
      <input
        aria-label={g.address}
        data-testid="git-sync-url"
        value={url}
        spellCheck={false}
        placeholder={own ? g.addressPlaceholderHttps : g.addressPlaceholder}
        disabled={!!busy}
        onChange={(e) => {
          setUrl(e.target.value);
          reset();
        }}
        className={cn(field, "font-mono text-[12px]")}
      />
      {!own && !checked && (
        <Push type="submit" primary testid="git-sync-connect" tip={g.connectTip} disabled={!url.trim() || !!busy}>
          {busy === "checking" ? g.checking : g.connect}
        </Push>
      )}
    </form>
  );

  return (
    <Group title={g.title} caption={checked || own ? g.never : g.caption} testid="git-sync">
      {address}
      {error && (
        <div data-testid="git-sync-error" className="px-3 py-2 text-[12px] text-destructive">
          {error}
        </div>
      )}
      {own && (
        <Lines>
          <p className="text-[11px] text-muted-foreground">{g.noGit}</p>
          {state.github && onGitHub && !github && (
            <Push testid="git-sync-github" tip={g.githubTip} onClick={() => setGithub(true)}>
              {g.github(state.github)}
            </Push>
          )}
          {github && onGitHub ? (
            <p className="text-[11px] text-muted-foreground" data-testid="git-sync-github-on">
              {g.usingGitHub(state.github ?? "")}{" "}
              <button type="button" className="underline underline-offset-2" onClick={() => setGithub(false)}>
                {g.tokenInstead}
              </button>
            </p>
          ) : (
            <>
              <input
                aria-label={g.token}
                data-testid="git-sync-token"
                type="password"
                value={token}
                placeholder={g.token}
                onChange={(e) => setToken(e.target.value)}
                className={field}
              />
              <p className="text-[11px] text-muted-foreground">{g.tokenDetail}</p>
            </>
          )}
        </Lines>
      )}
      {checked && (
        <Lines testid="git-sync-checks">
          <Ticked>{checked.outcome === "started" ? g.empty : g.holdsThis}</Ticked>
          {checked.git && <Ticked>{g.yourGit(checked.git)}</Ticked>}
        </Lines>
      )}
      {(checked || own) && (
        <>
          <label className="flex items-center gap-3 px-3 py-2">
            <span className="flex-1">{g.branch}</span>
            <input
              data-testid="git-sync-branch"
              value={branch}
              spellCheck={false}
              onChange={(e) => setBranch(e.target.value)}
              className={cn(field, "max-w-40 flex-none font-mono text-[12px]")}
            />
          </label>
          {askWho ? (
            <Lines>
              <div className="flex gap-2">
                <input
                  aria-label={g.name}
                  data-testid="git-sync-name"
                  value={name}
                  placeholder={g.name}
                  onChange={(e) => setName(e.target.value)}
                  className={field}
                />
                <input
                  aria-label={g.email}
                  data-testid="git-sync-email"
                  value={email}
                  placeholder={g.email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={field}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">{g.you}</p>
            </Lines>
          ) : (
            checked?.maker && (
              <p className="px-3 py-2 text-[11px] text-muted-foreground" data-testid="git-sync-byline">
                {g.byline}{" "}
                <b className="font-medium text-foreground">
                  {checked.maker.name} &lt;{checked.maker.email}&gt;
                </b>
                , {g.fromYourGit}
              </p>
            )
          )}
          <div className="flex justify-end gap-2 px-3 py-2">
            {checked && (
              <Push testid="git-sync-cancel" tip={g.cancelTip} onClick={reset}>
                {g.cancel}
              </Push>
            )}
            <Push
              primary
              testid="git-sync-send"
              tip={g.sendTip}
              disabled={!url.trim() || !!busy || (askWho && !(name.trim() && email.trim()))}
              onClick={() => void send()}
            >
              {g.send}
            </Push>
          </div>
        </>
      )}
    </Group>
  );
}

function Connected({
  state,
  outcome,
  onDisconnected,
}: {
  state: Extract<GitSyncState, { connected: true }>;
  outcome?: GitSyncOutcome;
  onDisconnected: (state: GitSyncState) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const inStep = !!state.lastSynced;
  const note = outcome === "behind" ? g.behind : outcome === "diverged" ? g.diverged : undefined;
  return (
    <Group title={g.title} caption={g.connectedCaption} testid="git-sync">
      <div className="flex items-center gap-2 px-3 py-2">
        <code data-testid="git-sync-address" className="min-w-0 flex-1 truncate font-mono text-[12px]">
          {state.url}
        </code>
        <DropdownMenu>
          <Tip text={g.moreTip}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={g.more}
                data-testid="git-sync-more"
                className="flex h-6 w-7 items-center justify-center rounded-md border border-input bg-card hover:bg-accent"
              >
                <Ellipsis className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent align="end">
            <DropdownMenuItem data-testid="git-sync-copy" onClick={() => void navigator.clipboard.writeText(state.url)}>
              {g.copyAddress}
            </DropdownMenuItem>
            <DropdownMenuItem data-testid="git-sync-disconnect" onClick={() => setConfirming(true)}>
              {g.disconnect}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="flex items-center gap-1.5 font-mono text-[12px]" data-testid="git-sync-branch-name">
          <GitBranch className="size-3.5" aria-hidden />
          {state.branch}
        </span>
        <span
          className="flex items-center gap-1.5 text-[12px]"
          data-testid="git-sync-state"
          data-state={inStep ? "in-step" : "waiting"}
        >
          <span className={cn("size-2 rounded-full", inStep ? "bg-success" : "bg-warning")} aria-hidden />
          {inStep ? g.inStep : g.waiting}
          {state.lastSynced && <span className="text-muted-foreground">· {g.synced(ago(state.lastSynced))}</span>}
        </span>
      </div>
      {note && (
        <p
          data-testid="git-sync-outcome"
          data-outcome={outcome}
          className="px-3 py-2 text-[11px] text-muted-foreground"
        >
          {note}
        </p>
      )}
      {confirming && (
        <div data-testid="git-sync-confirm" className="flex flex-col gap-1.5 px-3 py-2">
          <b className="text-[13px] font-semibold">{g.disconnectTitle}</b>
          <p className="text-[11px] text-muted-foreground">{g.disconnectDetail}</p>
          <div className="flex justify-end gap-2">
            <Push testid="git-sync-keep" tip={g.keepTip} onClick={() => setConfirming(false)}>
              {g.cancel}
            </Push>
            <Push
              primary
              testid="git-sync-disconnect-confirm"
              tip={g.disconnectConfirmTip}
              onClick={() => void spaka.invoke("git-sync:disconnect").then(onDisconnected)}
            >
              {g.disconnectConfirm}
            </Push>
          </div>
        </div>
      )}
    </Group>
  );
}

function Lines({ children, testid }: { children: ReactNode; testid?: string }) {
  return (
    <div data-testid={testid} className="flex flex-col gap-1.5 px-3 py-2">
      {children}
    </div>
  );
}

function Ticked({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[12px]">
      <span className="flex size-4 items-center justify-center rounded-full bg-success text-primary-foreground">
        <Check className="size-3" aria-hidden />
      </span>
      {children}
    </span>
  );
}
