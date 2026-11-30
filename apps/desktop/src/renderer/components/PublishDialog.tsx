// The Publish dialog (Q571, Q582: version A, one dialog whose content
// changes): it opens on the website's address at spaka.app, proposed from its
// name and checked while typed, with one button; the other hosting services
// are a row of their logos underneath, those that cannot run the website
// marked, with why. Without a Spaka account, the card of the address asks for
// the maker's e-mail and waits for the link, then publishing starts by itself.
// The real steps of the build and of the upload replace the content (screen
// F), then the success, with the address and a QR code to open it on a phone.
// Once the website is online, the dialog shows its state: its address, the
// button that puts its changes online, and what visitors sent. A dialog
// centred in the preview column, over a dimmed picture of the page; Escape or
// a click beside it closes it, except while publishing (Q392). During a
// template's adaptation, the page types still showing its contents are named
// first (Q311).
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  Inbox,
  Loader2,
  Mail,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { renderSVG } from "uqr";
import type { ProjectInfo, PublishInfo, SpakaNameCheck, SpakaPlace, SpakaPublishStep } from "../../shared/ipc";
import { runCommand } from "../hooks/useCommand";
import { useSpakaAccount } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { QR_GROUND } from "../lib/colors";
import { messageOf } from "../lib/errors";
import { HOST_LOGOS } from "../lib/host-logos";
import { APP_ICON } from "../lib/icon";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { stillToAdapt, useAdaptation } from "./AdaptationBar";
import { PublishElsewhere } from "./PublishElsewhere";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

const s = t.export.spaka;

/** The row of hosting services (Q571): each opens its way of publishing, with its steps. */
const HOSTS = [
  { id: "netlify", way: "static", logo: HOST_LOGOS.netlify },
  { id: "cloudflare", way: "cloudflare", logo: HOST_LOGOS.cloudflare },
  { id: "github", way: "static", logo: HOST_LOGOS.github },
  { id: "server", way: "node", logo: HOST_LOGOS.docker },
  { id: "folder", way: undefined, logo: undefined },
] as const;

type View = "spaka" | "elsewhere" | "publishing" | "done";
type Progress = Partial<Record<SpakaPublishStep, { done: number; total: number }>>;

export function PublishDialog({
  project,
  working,
  onClose,
}: {
  project: ProjectInfo;
  working: boolean;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>("spaka");
  const [elsewhereWay, setElsewhereWay] = useState<string | undefined>();
  const [place, setPlace] = useState<SpakaPlace | null>(null);
  const [info, setInfo] = useState<PublishInfo | null>(null);
  const [progress, setProgress] = useState<Progress>({});
  const [address, setAddress] = useState("");
  const [published, setPublished] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toAdapt = stillToAdapt(useAdaptation(project.id));
  const [anyway, setAnyway] = useState(false);

  useEffect(() => {
    void spaka
      .invoke("spaka:place")
      .then(setPlace)
      .catch((e) => setError(messageOf(e)));
    void spaka
      .invoke("export:choices")
      .then(setInfo)
      .catch(() => undefined);
  }, []);
  useEffect(
    () =>
      spaka.on("spaka:progress", (p) => {
        if (p.projectId === project.id) setProgress((was) => ({ ...was, [p.step]: { done: p.done, total: p.total } }));
      }),
    [project.id],
  );

  const publishing = view === "publishing";
  // Escape closes it, as a click beside it does (Q392); not while the website goes online.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !publishing && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, publishing]);

  const publish = async (name: string) => {
    setError(null);
    setProgress({});
    setAddress(`${name}.spaka.app`);
    setView("publishing");
    try {
      const result = await spaka.invoke("spaka:publish", name);
      setPublished(result.url);
      setPlace(await spaka.invoke("spaka:place"));
      setView("done");
    } catch (e) {
      const message = messageOf(e);
      setError(/cancelled/i.test(message) ? s.cancelled : message);
      setView("spaka");
    }
  };

  // Pages a static host could not run: what visitors send would not be kept there (Q553).
  const refused = info?.choices.find((c) => c.id === "static")?.refused ?? [];

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a click outside is for the pointer; Escape and the close button do the same from the keyboard
    <div
      data-testid="export-backdrop"
      className="absolute inset-0 z-10 no-drag flex items-center justify-center bg-scrim p-6 text-left animate-in fade-in-0"
      onMouseDown={(event) => event.target === event.currentTarget && !publishing && onClose()}
    >
      <div
        data-testid="export-dialog"
        data-view={view}
        role="dialog"
        aria-modal="true"
        aria-label={t.export.title}
        className="flex max-h-full w-full max-w-lg flex-col gap-5 overflow-y-auto rounded-xl border bg-background px-6 py-6 shadow-2xl animate-in fade-in-0 zoom-in-95"
      >
        {view === "publishing" ? (
          <Publishing address={address} progress={progress} />
        ) : view === "done" && published ? (
          <Success url={published} onDone={() => setView("spaka")} />
        ) : (
          <>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {place?.online && view === "spaka" ? (
                  <>
                    <h2 className="text-lg font-semibold">{project.name}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span className="font-medium text-success">● {s.live}</span> ·{" "}
                      {s.publishedAt(ago(place.online.at))}
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-lg font-semibold">{t.export.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {view === "elsewhere" ? t.export.intro : s.intro(project.name)}
                    </p>
                  </>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onClose}
                tip={t.export.closeTip}
                data-testid="export-close"
              >
                <X />
              </Button>
            </div>

            {toAdapt.length > 0 && !anyway ? (
              <section
                data-testid="publish-adaptation"
                className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning-muted0/5 p-4"
              >
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  <TriangleAlert className="size-4 text-warning" />
                  {t.adaptation.publish.title}
                </h3>
                <p className="text-sm text-muted-foreground">{t.adaptation.publish.body(toAdapt.map((a) => a.name))}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    data-testid="publish-continue-adaptation"
                    disabled={working}
                    tip={t.adaptation.publish.continueTip}
                    onClick={() => {
                      onClose();
                      void spaka.invoke("adaptation:continue");
                    }}
                  >
                    {t.adaptation.publish.continue}
                    <ArrowRight />
                  </Button>
                  <Button
                    variant="outline"
                    data-testid="publish-anyway"
                    tip={t.adaptation.publish.anywayTip}
                    onClick={() => setAnyway(true)}
                  >
                    {t.adaptation.publish.anyway}
                  </Button>
                </div>
              </section>
            ) : view === "elsewhere" ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="-mt-2 self-start"
                  tip={s.backTip}
                  data-testid="publish-back"
                  onClick={() => setView("spaka")}
                >
                  <ArrowLeft />
                  {s.back}
                </Button>
                <PublishElsewhere project={project} working={working} initialChoice={elsewhereWay} />
              </>
            ) : place?.online ? (
              <Online
                place={place.online}
                working={working}
                error={error}
                onUpdate={() => void publish(place.online!.name)}
                onContent={() => {
                  onClose();
                  runCommand("tab-content");
                }}
                onElsewhere={() => {
                  setElsewhereWay(undefined);
                  setView("elsewhere");
                }}
              />
            ) : (
              <>
                <FirstTime
                  suggested={place?.suggested}
                  working={working}
                  error={error}
                  onPublish={(name) => void publish(name)}
                />
                <Elsewhere
                  refused={refused}
                  onPick={(way) => {
                    setElsewhereWay(way);
                    setView("elsewhere");
                  }}
                />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Screen A the first time: the address, checked as it is typed, and the one button; the sign-in if need be. */
function FirstTime({
  suggested,
  working,
  error,
  onPublish,
}: {
  suggested: string | undefined;
  working: boolean;
  error: string | null;
  onPublish: (name: string) => void;
}) {
  const account = useSpakaAccount();
  const [name, setName] = useState("");
  const [check, setCheck] = useState<SpakaNameCheck | "checking" | { error: string } | null>(null);
  // Publishing waits for the sign-in, then starts by itself (Q582).
  const [wanted, setWanted] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (suggested && !name) setName(suggested);
  }, [suggested, name]);
  useEffect(() => {
    if (!name) return;
    setCheck("checking");
    const timer = setTimeout(() => {
      spaka
        .invoke("spaka:check-name", name)
        .then(setCheck)
        .catch((e) => setCheck({ error: messageOf(e) }));
    }, 300);
    return () => clearTimeout(timer);
  }, [name]);
  useEffect(() => {
    if (wanted && account?.status === "signed-in") {
      setWanted(null);
      onPublish(wanted);
    }
  }, [wanted, account, onPublish]);

  const usable = check && typeof check === "object" && "status" in check && ["free", "yours"].includes(check.status);
  const signingIn = wanted !== null && account?.status !== "signed-in";
  const start = () => {
    if (!usable) return;
    if (account?.status === "signed-in") onPublish(name);
    else setWanted(name);
  };

  return (
    <section
      data-testid="spaka-card"
      className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4"
    >
      <div className="flex items-center gap-2">
        <img src={APP_ICON} alt="" className="size-5" draggable={false} />
        <span className="flex-1 font-medium">{s.onSpaka}</span>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          {t.export.recommended}
        </span>
      </div>
      {signingIn ? (
        account?.status === "signing-in" ? (
          <div className="flex flex-col gap-2" data-testid="spaka-check-email">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Mail className="size-4" />
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{s.check}</p>
                <p className="text-muted-foreground">{s.sent(account.email)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              <span className="flex-1">{s.waiting}</span>
              <Button
                variant="outline"
                size="sm"
                tip={s.cancelSignInTip}
                data-testid="spaka-cancel-sign-in"
                onClick={() => {
                  setWanted(null);
                  void spaka.invoke("spaka:cancel-sign-in");
                }}
              >
                {s.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (email.trim()) void spaka.invoke("spaka:sign-in", email.trim());
            }}
          >
            <p className="text-sm text-muted-foreground">{s.signInFirst}</p>
            <div className="flex gap-2">
              <input
                type="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t.settings.spaka.placeholder}
                aria-label={s.email}
                className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
                data-testid="spaka-publish-email"
              />
              <Button type="submit" disabled={!email.trim()} tip={s.sendLinkTip} data-testid="spaka-publish-send-link">
                {s.sendLink}
              </Button>
            </div>
            {account?.status === "signed-out" && account.error && account.error !== "cancelled" && (
              <p className="text-xs text-destructive">{t.settings.spaka.errors[account.error]}</p>
            )}
          </form>
        )
      ) : (
        <>
          <label className="flex h-10 items-center rounded-md border bg-background px-3 text-sm focus-within:ring-[3px] focus-within:ring-ring/30">
            <input
              value={name}
              onChange={(event) => setName(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
              spellCheck={false}
              aria-label={s.address}
              className="min-w-0 flex-1 bg-transparent font-medium outline-none"
              data-testid="spaka-name"
            />
            <span className="text-muted-foreground">.spaka.app</span>
          </label>
          <NameLine check={check} onPick={setName} />
          <Button
            className="w-full"
            disabled={!usable || working}
            tip={s.publishTip}
            data-testid="spaka-publish"
            onClick={start}
          >
            <Upload />
            {s.publish(`${name}.spaka.app`)}
          </Button>
        </>
      )}
      {working && <p className="text-sm text-muted-foreground">{t.export.agentWorking}</p>}
      {error && (
        <p className="text-sm text-destructive" data-testid="export-error">
          {error}
        </p>
      )}
    </section>
  );
}

/** What the hosting says of the address typed. */
function NameLine({
  check,
  onPick,
}: {
  check: SpakaNameCheck | "checking" | { error: string } | null;
  onPick: (name: string) => void;
}) {
  if (!check) return null;
  const line = (text: ReactNode, tone: "soft" | "good" | "bad") => (
    <p
      data-testid="spaka-name-check"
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
  if (check.status === "free")
    return line(
      <>
        <Check className="size-3.5" />
        {s.free}
      </>,
      "good",
    );
  if (check.status === "yours")
    return line(
      <>
        <Check className="size-3.5" />
        {s.yours}
      </>,
      "good",
    );
  if (check.status === "taken")
    return line(
      <>
        {s.taken}
        {check.suggestions.map((free) => (
          <Tip key={free} text={s.addressTip}>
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
  return line(check.status === "reserved" ? s.reserved : s.invalid, "bad");
}

/** The row of the other hosting services, with their logos (Q571). */
function Elsewhere({ refused, onPick }: { refused: string[]; onPick: (way: string | undefined) => void }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {s.elsewhere}
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex flex-wrap gap-1.5" data-testid="publish-hosts">
        {HOSTS.map((host) => {
          const marked = host.way === "static" && refused.length > 0;
          return (
            <Tip key={host.id} text={s.elsewhereTip(s.hosts[host.id])}>
              <button
                type="button"
                data-testid={host.id === "folder" ? "publish-elsewhere" : "publish-host"}
                data-id={host.id}
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:bg-accent"
                onClick={() => onPick(host.way)}
              >
                {host.logo ? (
                  <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
                    <path d={host.logo} />
                  </svg>
                ) : (
                  <FolderOpen className="size-3.5" />
                )}
                {s.hosts[host.id]}
                {marked && <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />}
              </button>
            </Tip>
          );
        })}
      </div>
      {refused.length > 0 && <p className="text-xs text-muted-foreground">{s.pagesOnly(refused.join(", "))}</p>}
    </section>
  );
}

/** Screen F: the build's and the upload's real steps, and Cancel. */
function Publishing({ address, progress }: { address: string; progress: Progress }) {
  const order: SpakaPublishStep[] = ["pages", "images", "modules", "upload", "switch"];
  // The last step started is under way; those before it are done.
  const current = order.filter((step) => progress[step]).at(-1);
  const at = current ? order.indexOf(current) : -1;
  return (
    <section className="flex flex-col gap-4" data-testid="spaka-publishing">
      <div>
        <h2 className="text-lg font-semibold">{s.publishing(address)}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{s.publishingNote}</p>
      </div>
      <ol className="flex flex-col gap-2.5">
        {order
          .filter((step) => step !== "modules" || progress.modules)
          .map((step) => {
            const p = progress[step];
            const done = order.indexOf(step) < at;
            const running = step === current;
            const waiting = !p;
            return (
              <li
                key={step}
                data-testid="spaka-step"
                data-step={step}
                data-state={done ? "done" : running ? "running" : "waiting"}
                className={cn("flex flex-col gap-1.5 text-sm", waiting && "text-muted-foreground")}
              >
                <span className="flex items-center gap-2.5">
                  {done ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-success text-primary-foreground">
                      <Check className="size-2.5" strokeWidth={3.5} />
                    </span>
                  ) : running ? (
                    <Loader2 className="size-4 animate-spin text-primary" />
                  ) : (
                    <span className="size-4 rounded-full border-2" />
                  )}
                  <span className="flex-1">{s.steps[step]}</span>
                  {p && step !== "switch" && (p.total > 0 || running) && (
                    <span className="text-xs text-muted-foreground">
                      {running && p.total ? s.of(p.done, p.total) : `${p.total} ${s.stepCount[step]}`}
                    </span>
                  )}
                </span>
                {running && step === "upload" && p && p.total > 0 && (
                  <span className="ml-6.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary transition-[width]"
                      style={{ width: `${Math.round((p.done / p.total) * 100)}%` }}
                    />
                  </span>
                )}
              </li>
            );
          })}
      </ol>
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          tip={s.cancelPublishTip}
          data-testid="spaka-cancel-publish"
          onClick={() => void spaka.invoke("spaka:cancel-publish")}
        >
          {s.cancel}
        </Button>
      </div>
    </section>
  );
}

/** Screen F's success: the address, opened or copied, and a QR code to see it on a phone. */
function Success({ url, onDone }: { url: string; onDone: () => void }) {
  const host = new URL(url).host;
  const qr = useMemo(() => renderSVG(url, { border: 1 }), [url]);
  return (
    <section className="flex flex-col items-center gap-4 text-center" data-testid="spaka-success">
      <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success">
        <Check className="size-6" strokeWidth={3} />
      </span>
      <div>
        <h2 className="text-lg font-semibold">{s.online}</h2>
        <p className="mt-1 font-mono text-sm" data-testid="spaka-url">
          {host}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button tip={s.openSiteTip} data-testid="spaka-open" onClick={() => void spaka.invoke("app:open-link", url)}>
          <ExternalLink />
          {s.openSite}
        </Button>
        <CopyLink url={url} />
      </div>
      <div className="flex w-full items-center gap-4 rounded-lg border p-3 text-left">
        <span
          role="img"
          aria-label={s.qr(host)}
          data-testid="spaka-qr"
          className={cn("size-20 shrink-0 rounded-md p-1 [&_svg]:size-full", QR_GROUND)}
          // biome-ignore lint/security/noDangerouslySetInnerHtml: uqr's own SVG of the website's address
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <div className="text-sm">
          <p className="font-medium">{s.phone}</p>
          <p className="text-muted-foreground">{s.phoneHelp}</p>
        </div>
      </div>
      <Button variant="outline" className="w-full" tip={s.doneTip} data-testid="spaka-done" onClick={onDone}>
        {s.done}
      </Button>
    </section>
  );
}

function CopyLink({ url, small }: { url: string; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      variant="outline"
      size={small ? "sm" : "default"}
      tip={s.copyTip}
      data-testid="spaka-copy"
      onClick={() =>
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          timer.current = setTimeout(() => setCopied(false), 1500);
        })
      }
    >
      {copied ? <Check /> : <Copy />}
      {copied ? s.copied : s.copyLink}
    </Button>
  );
}

/** Screen A once online: the address, the changes put online, what visitors sent (Q571, Q574: no domain row). */
function Online({
  place,
  working,
  error,
  onUpdate,
  onContent,
  onElsewhere,
}: {
  place: { name: string; url: string };
  working: boolean;
  error: string | null;
  onUpdate: () => void;
  onContent: () => void;
  onElsewhere: () => void;
}) {
  return (
    <section className="flex flex-col gap-3" data-testid="spaka-online">
      {/* The address on its own line, the whole of it; its buttons under it. */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
        <span className="w-full break-all pb-1 font-mono text-sm" data-testid="spaka-url">
          {new URL(place.url).host}
        </span>
        <CopyLink url={place.url} small />
        <Button
          variant="outline"
          size="sm"
          tip={s.openSiteTip}
          data-testid="spaka-open"
          onClick={() => void spaka.invoke("app:open-link", place.url)}
        >
          <ExternalLink />
          {s.openSite}
        </Button>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
        <p className="text-sm text-muted-foreground">{s.updateHelp}</p>
        <Button className="w-full" disabled={working} tip={s.updateTip} data-testid="spaka-update" onClick={onUpdate}>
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
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <Inbox className="size-4 text-muted-foreground" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">{s.sent2}</p>
          <p className="text-muted-foreground">{s.sentHelp}</p>
        </div>
        <Button variant="outline" size="sm" tip={s.openContentTip} data-testid="spaka-content" onClick={onContent}>
          {s.openContent}
        </Button>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        tip={s.somewhereElseTip}
        data-testid="publish-elsewhere"
        onClick={onElsewhere}
      >
        {s.somewhereElse}
      </Button>
    </section>
  );
}

/** "2 hours ago", in the product's English. */
function ago(at: string): string {
  const seconds = Math.round((Date.parse(at) - Date.now()) / 1000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, size] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const)
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  return format.format(0, "minute");
}
