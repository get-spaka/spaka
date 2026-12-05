// The Git sync in the preview bar (Q736, version A): at the left of Publish,
// on a connected website only, a button with the branch and a dot (green in
// step, orange after a conflict, red when stopped), "Syncing…" at work,
// "2 waiting" out of reach. Its popover: the state, the address and branch,
// the last three commits, Sync, and Settings…. Below the bar, the notice of a
// conflict with Get mine back (Q737), or of a sync stopped (Q729).
import { CloudOff, GitBranch, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import type { GitSyncStatus } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { ago } from "./PublishParts";
import { Button } from "./ui/button";

const b = t.site.gitSync.bar;
const n = t.site.gitSync.notice;

/** The open website's Git sync at work, or null when it has none. */
export function useGitSync(projectId: string | undefined): GitSyncStatus | null {
  const [status, setStatus] = useState<GitSyncStatus | null>(null);
  useEffect(() => {
    setStatus(null);
    if (!projectId) return;
    let live = true;
    void spaka.invoke("git-sync:status").then((s) => live && setStatus(s));
    const off = spaka.on("git-sync:status", (s) => setStatus(s && s.projectId === projectId ? s : null));
    return () => {
      live = false;
      off();
    };
  }, [projectId]);
  return status;
}

const dotColor = (status: GitSyncStatus) =>
  status.state === "stopped" ? "bg-destructive" : status.state === "conflict" ? "bg-warning" : "bg-success";

export function GitSyncButton({
  status,
  folded,
  onSettings,
}: {
  status: GitSyncStatus;
  folded: boolean;
  onSettings: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchored = useRef<HTMLSpanElement>(null);
  const dot = <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dotColor(status))} />;
  const label =
    status.state === "syncing"
      ? b.syncing
      : status.state === "waiting"
        ? b.waiting(status.waiting)
        : status.state === "stopped"
          ? b.stopped
          : status.branch;
  const icon =
    status.state === "syncing" ? (
      <Loader2 className="animate-spin" />
    ) : status.state === "waiting" ? (
      <CloudOff />
    ) : (
      <GitBranch />
    );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <span ref={anchored} className="inline-flex">
          <Button
            variant="outline"
            size={folded ? "icon-sm" : "sm"}
            className={cn("no-drag relative h-7", folded && "w-8", open && "ring-2 ring-ring/50")}
            tip={b.tip(status.branch)}
            aria-label={folded ? label : undefined}
            data-testid="git-sync-button"
            data-state={status.state}
            onClick={() => setOpen((o) => !o)}
          >
            {icon}
            {!folded && <span data-testid="git-sync-button-label">{label}</span>}
            {status.state !== "syncing" && status.state !== "waiting" && (
              <span className={cn("flex", folded && "absolute top-1 right-1")}>{dot}</span>
            )}
          </Button>
        </span>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          onInteractOutside={(event) => {
            if (event.target instanceof Node && anchored.current?.contains(event.target)) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => event.preventDefault()}
          data-testid="git-sync-popover"
          className={cn(
            "no-drag z-50 flex w-80 flex-col gap-3 rounded-xl border bg-popover p-4 text-left text-sm text-popover-foreground shadow-xl outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          )}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t.site.gitSync.title}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs" data-testid="git-sync-popover-state">
                {dot}
                <span>{stateWords(status)}</span>
                <span className="text-muted-foreground">
                  · {status.lastSynced ? b.synced(ago(status.lastSynced)) : b.never}
                </span>
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7"
              tip={b.syncTip}
              disabled={status.state === "syncing"}
              data-testid="git-sync-now"
              onClick={() => void spaka.invoke("git-sync:sync")}
            >
              <RefreshCw className={status.state === "syncing" ? "animate-spin" : undefined} />
              {b.sync}
            </Button>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 flex-1 truncate font-mono" data-testid="git-sync-popover-url">
              {status.url}
            </span>
            <span className="flex shrink-0 items-center gap-1 font-mono">
              <GitBranch className="size-3" aria-hidden />
              {status.branch}
            </span>
          </div>
          {status.recent.length ? (
            <ul className="flex flex-col gap-2 border-t pt-3" data-testid="git-sync-commits">
              {status.recent.map((c) => (
                <li key={c.id} className="flex flex-col" data-testid="git-sync-commit">
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <time className="shrink-0 text-xs text-muted-foreground">{ago(new Date(c.at).toISOString())}</time>
                  </span>
                  <small className="text-xs text-muted-foreground">{b.by(c.author, c.coAuthors)}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t pt-3 text-xs text-muted-foreground">{b.noCommit}</p>
          )}
          <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span>{b.every}</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs text-primary"
              tip={b.settingsTip}
              data-testid="git-sync-settings"
              onClick={() => {
                setOpen(false);
                onSettings();
              }}
            >
              {b.settings}
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function stateWords(status: GitSyncStatus): string {
  switch (status.state) {
    case "syncing":
      return b.stateSyncing;
    case "waiting":
      return b.stateWaiting(status.waiting);
    case "conflict":
      return b.stateConflict;
    case "stopped":
      return b.stateStopped;
    default:
      return b.stateInStep;
  }
}

/** The notice under the bar: a conflict's (Q728, Q737), or a stopped sync's (Q729). */
export function GitSyncNotice({ status, onSettings }: { status: GitSyncStatus | null; onSettings: () => void }) {
  const [copied, setCopied] = useState(false);
  if (!status) return null;
  const conflict = status.state === "conflict" ? status.conflict : undefined;
  const stopped = status.state === "stopped" ? status.stopped : undefined;
  if (!conflict && !stopped) return null;
  const text = conflict
    ? conflict.refused !== undefined
      ? n.refused(conflict.branch, conflict.refused.split("\n")[0] ?? "")
      : n.conflict(conflict.branch)
    : stopped?.reason === "too-large"
      ? stopped.file
        ? n.tooLarge(stopped.file)
        : n.tooLargeUnnamed
      : stopped?.reason === "refused"
        ? n.refusedSignIn
        : n.failed(stopped?.message ?? "");
  return (
    <div
      role="status"
      data-testid="git-sync-notice"
      data-kind={conflict ? "conflict" : stopped?.reason}
      className={cn(
        "flex shrink-0 items-start gap-2.5 border-b px-4 py-2.5 text-sm",
        conflict ? "bg-warning-muted" : "bg-destructive/10",
      )}
    >
      <TriangleAlert className={cn("mt-0.5 size-4 shrink-0", conflict ? "text-warning" : "text-destructive")} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p data-testid="git-sync-notice-text">{text}</p>
        <div className="flex flex-wrap gap-2">
          {conflict ? (
            <>
              {conflict.mine && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7"
                  tip={n.mineBackTip}
                  data-testid="git-sync-mine-back"
                  onClick={() => void spaka.invoke("git-sync:mine-back")}
                >
                  {n.mineBack}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-7"
                tip={n.copyBranchTip}
                data-testid="git-sync-copy-branch"
                onClick={() =>
                  void navigator.clipboard.writeText(conflict.branch).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  })
                }
              >
                {copied ? n.copied : n.copyBranch}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7"
                tip={n.dismissTip}
                data-testid="git-sync-dismiss"
                onClick={() => void spaka.invoke("git-sync:dismiss")}
              >
                {n.dismiss}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-7"
                tip={n.retryTip}
                data-testid="git-sync-retry"
                onClick={() => void spaka.invoke("git-sync:sync")}
              >
                {n.retry}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7"
                tip={n.settingsTip}
                data-testid="git-sync-notice-settings"
                onClick={onSettings}
              >
                {n.settings}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
