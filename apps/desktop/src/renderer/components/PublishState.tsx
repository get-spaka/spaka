// The Publish button once the website is online (Q591, screen C, version A
// lightened): it says the website's state, "Online · 3 changes", and opens a
// popover anchored to it, not the dialog. The popover gives the website's
// name and when it was published, Copy link and Open as icon buttons whose
// tips give the address, the changes not online yet named by page, and the
// one button that publishes them. Publishing runs in the popover itself: its
// real steps, then "Everything is online."; the popover may be closed
// meanwhile, the button then saying "Publishing…", filled as it goes.
import { Check, Copy, ExternalLink, Loader2, Upload } from "lucide-react";
import { Popover } from "radix-ui";
import { type ComponentProps, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { GitHubPublishStep, PendingChange, PublishStatus, SpakaPublishStep } from "../../shared/ipc";
import { runCommand } from "../hooks/useCommand";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { pageName } from "./PagesGrid";
import { ago, StepList } from "./PublishParts";
import { Button } from "./ui/button";

const c = t.export.state;
const s = t.export.spaka;
const g = t.export.github;

type Step = SpakaPublishStep | GitHubPublishStep;
type Progress = Partial<Record<Step, { done: number; total: number }>>;
const ORDER: Record<PublishStatus["service"], Step[]> = {
  spaka: ["pages", "images", "modules", "upload", "switch"],
  github: ["pages", "images", "modules", "upload", "build"],
};
/** How many lines of changes the popover lists before "and 3 more". */
const SHOWN = 6;

/** A publishing started from the popover, which lasts when the popover is closed. */
export type PublishRun =
  | { phase: "idle" }
  | { phase: "publishing"; progress: Progress }
  | { phase: "done" }
  | { phase: "failed"; message: string };

/**
 * The open website's state online, read again when its history changes
 * (each turn, each edit), when the dialog or the popover opens or closes,
 * and once a publishing ends; and the publishing run from the popover.
 */
export function usePublishState(projectId: string | undefined, history: unknown, over: boolean) {
  const [status, setStatus] = useState<PublishStatus | null>(null);
  const [run, setRun] = useState<PublishRun>({ phase: "idle" });
  const asked = useRef(0);
  const refresh = useCallback(() => {
    const ask = ++asked.current;
    if (!projectId) return setStatus(null);
    void spaka
      .invoke("publish:status")
      .then((next) => ask === asked.current && setStatus(next))
      .catch(() => ask === asked.current && setStatus(null));
  }, [projectId]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the history, and the dialog or the popover opening or closing, say when to read it again
  useEffect(refresh, [refresh, history, over]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another website starts with nothing under way
  useEffect(() => setRun({ phase: "idle" }), [projectId]);
  useEffect(() => {
    const step = (p: { projectId: string; step: Step; done: number; total: number }) => {
      if (p.projectId !== projectId) return;
      setRun((was) =>
        was.phase === "publishing"
          ? { phase: "publishing", progress: { ...was.progress, [p.step]: { done: p.done, total: p.total } } }
          : was,
      );
    };
    const offSpaka = spaka.on("spaka:progress", step);
    const offGitHub = spaka.on("github:progress", step);
    return () => {
      offSpaka();
      offGitHub();
    };
  }, [projectId]);
  const publish = useCallback(async () => {
    if (!status) return;
    setRun({ phase: "publishing", progress: {} });
    try {
      await spaka.invoke(status.service === "github" ? "github:publish" : "spaka:publish", status.name);
      setRun({ phase: "done" });
    } catch (e) {
      const message = messageOf(e);
      setRun(/cancelled/i.test(message) ? { phase: "idle" } : { phase: "failed", message });
    }
    refresh();
  }, [status, refresh]);
  return { status, run, publish, settle: () => setRun((r) => (r.phase === "done" ? { phase: "idle" } : r)) };
}

/** How far a publishing is, from 0 to 1, by its steps. */
function fraction(order: Step[], progress: Progress): number {
  const current = order.filter((step) => progress[step]).at(-1);
  if (!current) return 0.03;
  const p = progress[current]!;
  const within = p.total ? p.done / p.total : 0.5;
  return Math.min(1, (order.indexOf(current) + within) / order.length);
}

/** The bar's Publish button saying the state; folded, the icon and a dot. */
export function PublishStateButton({
  status,
  run,
  folded,
  open,
  ...props
}: {
  status: PublishStatus;
  run: PublishRun;
  folded: boolean;
  open: boolean;
} & ComponentProps<"button">) {
  const count = status.changes?.length ?? 0;
  const state =
    run.phase === "publishing" ? "publishing" : run.phase === "failed" ? "failed" : count ? "changes" : "online";
  const label =
    state === "publishing" ? c.publishing : state === "failed" ? c.failed : count ? c.onlineChanges(count) : c.online;
  const tip =
    state === "publishing" ? c.publishingTip : state === "failed" ? c.failedTip : count ? c.changesTip(count) : c.tip;
  const dot = (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        state === "failed" ? "bg-destructive" : state === "changes" && folded ? "bg-warning" : "bg-success",
      )}
    />
  );
  return (
    <Button
      variant="outline"
      size={folded ? "icon-sm" : "sm"}
      className={cn("no-drag relative h-7 overflow-hidden", folded && "w-8", open && "ring-2 ring-ring/50")}
      tip={tip}
      command="publish"
      aria-label={folded ? label : undefined}
      data-testid="export-open"
      data-tour="publish"
      data-state={state}
      {...props}
    >
      {run.phase === "publishing" && (
        <span
          aria-hidden
          data-testid="publish-state-fill"
          className="absolute inset-y-0 left-0 bg-primary/15 transition-[width]"
          style={{ width: `${Math.round(fraction(ORDER[status.service], run.progress) * 100)}%` }}
        />
      )}
      {folded ? (
        <>
          {state === "publishing" ? <Loader2 className="animate-spin" /> : <Upload />}
          {state !== "publishing" && <span className="absolute top-1 right-1 flex">{dot}</span>}
        </>
      ) : (
        <>
          {state === "publishing" ? <Loader2 className="relative animate-spin text-primary" /> : dot}
          <span className="relative" data-testid="publish-state-label">
            {label}
          </span>
        </>
      )}
    </Button>
  );
}

/** The popover anchored to the button: the state, the changes, and publishing them. */
export function PublishPopover({
  status,
  run,
  projectName,
  open,
  onOpenChange,
  onPublish,
  onDetails,
  anchor,
}: {
  status: PublishStatus;
  run: PublishRun;
  projectName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublish: () => void;
  onDetails: () => void;
  /** The button the popover is anchored to, which opens and closes it itself. */
  anchor: ReactNode;
}) {
  const anchored = useRef<HTMLSpanElement>(null);
  const url = new URL(status.url);
  const host = `${url.host}${url.pathname.replace(/\/$/, "")}`;
  const changes = status.changes;
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Anchor asChild>
        <span ref={anchored} className="inline-flex">
          {anchor}
        </span>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          // A click on the button is the button's: it closes the popover itself.
          onInteractOutside={(event) => {
            if (event.target instanceof Node && anchored.current?.contains(event.target)) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => event.preventDefault()}
          data-testid="publish-popover"
          data-phase={run.phase}
          className={cn(
            "no-drag z-50 flex w-80 flex-col gap-3 rounded-xl border bg-popover p-4 text-left text-sm text-popover-foreground shadow-xl outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          )}
        >
          {run.phase === "publishing" ? (
            <StepList
              prefix="popover"
              compact
              title={status.service === "github" ? g.publishing : s.publishing(host)}
              note={status.service === "github" ? g.publishingNote : s.publishingNote}
              order={ORDER[status.service]}
              progress={run.progress}
              labels={(status.service === "github" ? g.steps : s.steps) as Record<Step, string>}
              counts={status.service === "github" ? g.stepCount : s.stepCount}
              {...(status.service === "github" ? { notes: { build: g.buildNote } } : {})}
              onCancel={() =>
                void spaka.invoke(status.service === "github" ? "github:cancel-publish" : "spaka:cancel-publish")
              }
            />
          ) : (
            <>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{projectName}</p>
                  <p
                    className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs"
                    data-testid="publish-popover-state"
                  >
                    {run.phase === "failed" ? (
                      <>
                        <span className="size-2 rounded-full bg-destructive" aria-hidden />
                        <span className="font-medium text-destructive">{c.failed}</span>
                      </>
                    ) : (
                      <>
                        <span className="size-2 rounded-full bg-success" aria-hidden />
                        <span className="font-medium text-success">{s.live}</span>
                        <span className="text-muted-foreground">· {s.publishedAt(ago(status.at))}</span>
                      </>
                    )}
                  </p>
                </div>
                <CopyIcon url={status.url} host={host} />
                <Button
                  variant="outline"
                  size="icon-sm"
                  tip={c.openTip(host)}
                  data-testid="publish-popover-open"
                  onClick={() => void spaka.invoke("app:open-link", status.url)}
                >
                  <ExternalLink />
                </Button>
              </div>
              {run.phase === "failed" ? (
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs text-muted-foreground" data-testid="publish-popover-error">
                    {run.message} {c.failedLine}
                  </p>
                  <Button tip={c.tryAgainTip} data-testid="publish-popover-retry" onClick={onPublish}>
                    {c.tryAgain}
                  </Button>
                </div>
              ) : changes && changes.length === 0 ? (
                <p
                  className="flex items-center gap-2 rounded-lg border px-3 py-2.5"
                  data-testid="publish-popover-up-to-date"
                >
                  <span className="flex size-4 items-center justify-center rounded-full bg-success text-primary-foreground">
                    <Check className="size-2.5" strokeWidth={3.5} />
                  </span>
                  {c.upToDate}
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 rounded-lg border border-primary/25 bg-primary/5 p-3">
                  {changes ? (
                    <>
                      <p className="text-xs text-muted-foreground">{c.waiting(changes.length)}</p>
                      <ul className="flex flex-col gap-1" data-testid="publish-popover-changes">
                        {changes.slice(0, changes.length > SHOWN ? SHOWN - 1 : SHOWN).map((change) => (
                          <ChangeLine key={keyOf(change)} change={change} />
                        ))}
                        {changes.length > SHOWN && (
                          <li className="text-xs text-muted-foreground">{c.more(changes.length - SHOWN + 1)}</li>
                        )}
                      </ul>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">{c.unknown}</p>
                  )}
                  <Button tip={c.publishTip} data-testid="publish-popover-publish" onClick={onPublish}>
                    <Upload />
                    {changes ? c.publishN(changes.length) : s.update}
                  </Button>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-xs">
                {status.service === "spaka" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-auto px-0 py-0 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
                    tip={c.sentTip}
                    data-testid="publish-popover-content"
                    onClick={() => {
                      onOpenChange(false);
                      runCommand("tab-content");
                    }}
                  >
                    {c.sent}
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto px-0 py-0 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
                  tip={c.detailsTip}
                  data-testid="publish-popover-details"
                  onClick={onDetails}
                >
                  {c.details}
                </Button>
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function keyOf(change: PendingChange): string {
  switch (change.kind) {
    case "page":
      return `page ${change.route}`;
    case "records":
      return `records ${change.group}`;
    case "content":
      return `content ${change.datasource}`;
    default:
      return change.kind;
  }
}

/** A change's line: what it is, and on the right what kind of change. */
function ChangeLine({ change }: { change: PendingChange }) {
  const [name, detail] =
    change.kind === "page"
      ? [pageName(change.route), change.how === "added" ? c.added : change.how === "removed" ? c.removed : change.route]
      : change.kind === "records"
        ? [change.group, c.records]
        : change.kind === "content"
          ? [pageName(`/${change.datasource}`), c.content]
          : change.kind === "pictures"
            ? [c.pictures(change.count), ""]
            : [c.everywhere, c.everywhereDetail];
  return (
    <li className="flex items-baseline gap-2" data-testid="publish-popover-change" data-kind={change.kind}>
      <span className="min-w-0 truncate">{name}</span>
      {detail && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{detail}</span>}
    </li>
  );
}

/** Copy link as an icon button, its tip giving the address; ticked a moment once copied. */
function CopyIcon({ url, host }: { url: string; host: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      variant="outline"
      size="icon-sm"
      tip={copied ? c.copied : c.copyTip(host)}
      data-testid="publish-popover-copy"
      onClick={() =>
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          timer.current = setTimeout(() => setCopied(false), 1500);
        })
      }
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}
