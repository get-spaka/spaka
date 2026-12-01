// GitHub Pages in the Publish dialog (Q584), published by Spaka itself through
// the Spaka Publish app (Q587). The connection first, since the account is part
// of the address (Q588, version A), in two steps shown from the start: the code
// entered on github.com, then the app installed on the account, ticked by
// itself when it already is (Q589, version A). Then the repository's name,
// proposed from the website's and checked on the account, and one button; from
// there, Spaka's own screens: the real steps, GitHub's build among them, the
// success with a QR code, and the website's state with its update and its
// repository.
import { Check, ExternalLink, Loader2, ShieldCheck, Upload, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type {
  GitHubAccountState,
  GitHubNameCheck,
  GitHubPlace,
  GitHubPublishStep,
  ProjectInfo,
} from "../../shared/ipc";
import { useGitHubAccount } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { HOST_LOGOS } from "../lib/host-logos";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { ago, CopyLink, StepList, Success } from "./PublishParts";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

const g = t.export.github;
const s = t.export.spaka;

type Progress = Partial<Record<GitHubPublishStep, { done: number; total: number }>>;

export function PublishGitHub({
  project,
  working,
  below,
  footer,
  onClose,
  onElsewhere,
  onBusy,
}: {
  project: ProjectInfo;
  working: boolean;
  /** What every state shows under its card: the forms' services, the domain name's help. */
  below?: ReactNode;
  footer: ReactNode;
  onClose: () => void;
  /** Back to the other hosting services. */
  onElsewhere: () => void;
  /** Publishing: the dialog cannot be closed meanwhile. */
  onBusy: (busy: boolean) => void;
}) {
  const account = useGitHubAccount();
  const [place, setPlace] = useState<GitHubPlace | null>(null);
  const [phase, setPhase] = useState<"form" | "publishing" | "done">("form");
  const [progress, setProgress] = useState<Progress>({});
  const [published, setPublished] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: read again once connected, for the account's name
  useEffect(() => {
    void spaka
      .invoke("github:place")
      .then(setPlace)
      .catch((e) => setError(messageOf(e)));
  }, [account?.status]);
  useEffect(
    () =>
      spaka.on("github:progress", (p) => {
        if (p.projectId === project.id) setProgress((was) => ({ ...was, [p.step]: { done: p.done, total: p.total } }));
      }),
    [project.id],
  );
  // Installed nowhere any more (removed on GitHub since): Spaka looks for the install again.
  useEffect(() => {
    if (account?.status === "install" && !account.waiting) void spaka.invoke("github:connect");
  }, [account]);

  const publish = async (name: string) => {
    setError(null);
    setProgress({});
    setPhase("publishing");
    onBusy(true);
    try {
      const result = await spaka.invoke("github:publish", name);
      setPublished(result.url);
      setPlace(await spaka.invoke("github:place"));
      setPhase("done");
    } catch (e) {
      const message = messageOf(e);
      setError(/cancelled/i.test(message) ? s.cancelled : message);
      setPhase("form");
    } finally {
      onBusy(false);
    }
  };

  if (phase === "publishing")
    return (
      <StepList
        prefix="github"
        title={g.publishing}
        note={g.publishingNote}
        order={["pages", "images", "modules", "upload", "build"] as GitHubPublishStep[]}
        progress={progress}
        labels={g.steps}
        counts={g.stepCount}
        notes={{ build: g.buildNote }}
        onCancel={() => void spaka.invoke("github:cancel-publish")}
      />
    );
  if (phase === "done" && published) return <Success prefix="github" url={published} onDone={() => setPhase("form")} />;

  const connected = account?.status === "connected" ? account : undefined;
  const online = connected && place?.online;
  const connecting = account?.status === "code" || account?.status === "install";

  const header = (title: string, line: ReactNode) => (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card">
        <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
          <path d={HOST_LOGOS.github} />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground" data-testid="github-line">
          {line}
        </p>
      </div>
      <Button variant="ghost" size="icon-sm" onClick={onClose} tip={t.export.closeTip} data-testid="export-close">
        <X />
      </Button>
    </div>
  );

  return (
    <section
      className="flex flex-col gap-5"
      data-testid="publish-github"
      data-state={online ? "online" : (account?.status ?? "")}
    >
      {online && place?.online
        ? header(
            project.name,
            <>
              <span className="font-medium text-success">● {s.live}</span> {g.onGitHub(ago(place.online.at))}
            </>,
          )
        : connected
          ? header(
              g.title,
              <>
                {g.connectedAs(connected.login)} ·{" "}
                <Tip text={g.changeTip}>
                  <button
                    type="button"
                    data-testid="github-change"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                    onClick={() => void spaka.invoke("github:disconnect").then(() => spaka.invoke("github:connect"))}
                  >
                    {g.change}
                  </button>
                </Tip>
              </>,
            )
          : connecting
            ? header(g.connecting, g.connectingLine)
            : header(g.title, g.line)}

      {online && place?.online ? (
        <Online
          place={place.online}
          working={working}
          error={error}
          onUpdate={() => void publish(place.online!.repo.split("/")[1]!)}
          onElsewhere={onElsewhere}
        />
      ) : connected ? (
        <NameCard
          login={connected.login}
          suggested={place?.suggested}
          working={working}
          error={error}
          onPublish={(name) => void publish(name)}
        />
      ) : (
        <Connect account={account} />
      )}
      {below}
      {!online && footer}
    </section>
  );
}

type StepState = "later" | "now" | "done";

/** A step of the connection: its number or a tick, its title, and what it asks while it is the one to do. */
function ConnectStep({
  n,
  state,
  title,
  children,
}: {
  n: number;
  state: StepState;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li
      className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 gap-y-2"
      data-testid="github-connect-step"
      data-state={state}
    >
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full border-2 text-[11px] font-semibold",
          state === "done" && "border-success bg-success text-primary-foreground",
          state === "now" && "border-primary text-primary",
          state === "later" && "text-muted-foreground",
        )}
      >
        {state === "done" ? <Check className="size-3" strokeWidth={3} /> : n}
      </span>
      <span
        className={cn(
          "text-sm leading-5",
          state === "now" ? "font-medium" : state === "later" && "text-muted-foreground",
        )}
      >
        {title}
      </span>
      {children && <div className="col-start-2 flex flex-col gap-2">{children}</div>}
    </li>
  );
}

function Waiting({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin" />
      <span className="flex-1">{text}</span>
      <Button
        variant="outline"
        size="sm"
        tip={g.cancelTip}
        data-testid="github-cancel"
        onClick={() => void spaka.invoke("github:cancel")}
      >
        {g.cancel}
      </Button>
    </div>
  );
}

/** Not connected, or connecting: the two steps, shown from the start (Q589). */
function Connect({ account }: { account: GitHubAccountState | undefined }) {
  const code = account?.status === "code" ? account : undefined;
  const install = account?.status === "install" ? account : undefined;
  const error = account?.status === "signed-out" && account.error ? g.errors[account.error] : "";
  const idle = !code && !install;
  return (
    <div
      className={cn("flex flex-col gap-4 rounded-lg p-4", idle ? "border border-primary/40 bg-primary/5" : "border")}
      data-testid="github-connect"
    >
      {idle && <p className="font-medium">{g.connect}</p>}
      <ol className="flex flex-col gap-3">
        <ConnectStep
          n={1}
          state={install ? "done" : code ? "now" : "now"}
          title={install ? g.codeEntered(install.login) : code ? g.enterCode : g.stepCode}
        >
          {code && (
            <>
              <div
                className="rounded-lg border border-dashed bg-muted py-3 text-center font-mono text-2xl font-semibold tracking-[0.15em]"
                data-testid="github-code"
              >
                {code.code}
              </div>
              <Button
                className="w-full"
                tip={g.copyAndOpenTip}
                data-testid="github-open-code"
                onClick={() => void spaka.invoke("github:open", "code")}
              >
                <ExternalLink />
                {g.copyAndOpen}
              </Button>
              <Waiting text={g.waitingCode} />
            </>
          )}
        </ConnectStep>
        <ConnectStep n={2} state={install ? "now" : "later"} title={g.stepInstall}>
          {install && (
            <>
              <p className="text-sm">{g.clickInstall}</p>
              <p className="text-xs text-muted-foreground">{g.advice}</p>
              <Button
                className="w-full"
                tip={g.openInstallTip}
                data-testid="github-open-install"
                onClick={() => void spaka.invoke("github:open", "install")}
              >
                <ExternalLink />
                {g.openGitHub}
              </Button>
              <Waiting text={g.waitingInstall} />
            </>
          )}
        </ConnectStep>
      </ol>
      {idle && (
        <>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="mt-px size-3.5 shrink-0" />
            {g.rights}
          </p>
          <Button
            className="w-full"
            tip={g.connectTip}
            data-testid="github-connect-start"
            onClick={() => void spaka.invoke("github:connect")}
          >
            {g.connectButton}
          </Button>
          {error && (
            <p className="text-xs text-destructive" data-testid="github-connect-error">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Connected: the repository's name, proposed from the website's and checked on the account, and one button. */
function NameCard({
  login,
  suggested,
  working,
  error,
  onPublish,
}: {
  login: string;
  suggested: string | undefined;
  working: boolean;
  error: string | null;
  onPublish: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [check, setCheck] = useState<GitHubNameCheck | "checking" | { error: string } | null>(null);
  useEffect(() => {
    if (suggested && !name) setName(suggested);
  }, [suggested, name]);
  useEffect(() => {
    if (!name) return;
    setCheck("checking");
    const timer = setTimeout(() => {
      spaka
        .invoke("github:check-name", name)
        .then(setCheck)
        .catch((e) => setCheck({ error: messageOf(e) }));
    }, 300);
    return () => clearTimeout(timer);
  }, [name]);
  const usable =
    check && typeof check === "object" && "status" in check && (check.status === "free" || check.status === "yours");
  const address = `${login.toLowerCase()}.github.io/${name}`;
  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4"
      data-testid="github-card"
    >
      <label className="flex h-10 items-center rounded-md border bg-background px-3 text-sm focus-within:ring-[3px] focus-within:ring-ring/30">
        <span className="text-muted-foreground">{login.toLowerCase()}.github.io/</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value.replace(/[^A-Za-z0-9._-]/g, ""))}
          spellCheck={false}
          aria-label={g.repoLabel}
          className="min-w-0 flex-1 bg-transparent font-medium outline-none"
          data-testid="github-name"
        />
      </label>
      <NameLine check={check} onPick={setName} />
      <p className="text-xs text-muted-foreground">{g.repoNote}</p>
      <Button
        className="w-full"
        disabled={!usable || working}
        tip={g.publishTip}
        data-testid="github-publish"
        onClick={() => usable && onPublish(name)}
      >
        <Upload />
        {g.publish(address)}
      </Button>
      {working && <p className="text-sm text-muted-foreground">{t.export.agentWorking}</p>}
      {error && (
        <p className="text-sm text-destructive" data-testid="export-error">
          {error}
        </p>
      )}
    </section>
  );
}

function NameLine({
  check,
  onPick,
}: {
  check: GitHubNameCheck | "checking" | { error: string } | null;
  onPick: (name: string) => void;
}) {
  if (!check) return null;
  const line = (text: ReactNode, tone: "soft" | "good" | "bad") => (
    <p
      data-testid="github-name-check"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-xs",
        tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {text}
    </p>
  );
  if (check === "checking") return line(s.checking, "soft");
  if ("error" in check) return line(check.error, "bad");
  if (check.status === "free" || check.status === "yours")
    return line(
      <>
        <Check className="size-3.5" />
        {check.status === "free" ? g.free : g.yours}
      </>,
      "good",
    );
  if (check.status === "taken")
    return line(
      <>
        {g.taken}
        {check.suggestions.map((free) => (
          <Tip key={free} text={g.pickTip}>
            <button
              type="button"
              className="rounded-full border px-2 py-0.5 font-medium text-foreground hover:bg-accent"
              onClick={() => onPick(free)}
            >
              {free}
            </button>
          </Tip>
        ))}
      </>,
      "bad",
    );
  return line(g.invalid, "bad");
}

/** Online: the address, the changes put online, the repository; no "What visitors sent", GitHub Pages keeps nothing. */
function Online({
  place,
  working,
  error,
  onUpdate,
  onElsewhere,
}: {
  place: NonNullable<GitHubPlace["online"]>;
  working: boolean;
  error: string | null;
  onUpdate: () => void;
  onElsewhere: () => void;
}) {
  const parsed = new URL(place.url);
  return (
    <section className="flex flex-col gap-3" data-testid="github-online">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
        <span className="w-full break-all pb-1 font-mono text-sm" data-testid="github-url">
          {`${parsed.host}${parsed.pathname.replace(/\/$/, "")}`}
        </span>
        <CopyLink url={place.url} small testid="github-copy" />
        <Button
          variant="outline"
          size="sm"
          tip={s.openSiteTip}
          data-testid="github-open"
          onClick={() => void spaka.invoke("app:open-link", place.url)}
        >
          <ExternalLink />
          {s.openSite}
        </Button>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
        <p className="text-sm text-muted-foreground">{s.updateHelp}</p>
        <Button className="w-full" disabled={working} tip={s.updateTip} data-testid="github-update" onClick={onUpdate}>
          <Upload />
          {s.update}
        </Button>
        {working && <p className="text-sm text-muted-foreground">{t.export.agentWorking}</p>}
        {error && (
          <p className="text-sm text-destructive" data-testid="export-error">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button
          variant="ghost"
          size="sm"
          tip={g.repositoryTip}
          data-testid="github-repository"
          onClick={() => void spaka.invoke("app:open-link", place.repoUrl)}
        >
          {g.repository}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          tip={s.somewhereElseTip}
          data-testid="publish-elsewhere"
          onClick={onElsewhere}
        >
          {s.somewhereElse}
        </Button>
      </div>
    </section>
  );
}
