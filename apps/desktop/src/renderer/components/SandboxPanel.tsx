// Spaka's sandbox does not start on Linux (Q816, Q819): neither the agent nor a
// website's server code runs. The start screen becomes a page that says why and
// how to repair it, with Check again; in a website or app, a bar over the
// message box says it in one line and opens the same explanation.
import { Check, Copy, Loader2, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SandboxState } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { CLOSE_BUTTON, CLOSE_CROSS } from "../lib/colors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { ExpandSidebarButton } from "./UpdateNote";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

/** The command that installs Spaka again from its apt repository, its AppArmor profile with it. */
export const REINSTALL = "sudo apt install --reinstall spaka";

export type SandboxFailed = Extract<SandboxState, { state: "failed" }>;

// Whether the explanation is open over the window: the app hides the page's native view meanwhile, as
// for its other dialogs, since nothing the interface draws goes above it.
let helpOpen = false;
const helpListeners = new Set<() => void>();
const setHelpOpen = (open: boolean) => {
  helpOpen = open;
  for (const listener of helpListeners) listener();
};
/** Closes the sandbox's explanation: as it goes, or as the page takes the whole window. */
export const closeHelp = () => setHelpOpen(false);

/** Whether the sandbox's explanation is open, for the app to hide the page under it. */
export function useSandboxHelpOpen(): boolean {
  return useSyncExternalStore(subscribeHelp, () => helpOpen);
}

function subscribeHelp(listener: () => void) {
  helpListeners.add(listener);
  return () => {
    helpListeners.delete(listener);
  };
}

// A press sent and not heard back yet: a second one, before "checking" comes, runs no second check.
let checkSent = false;
const checkAgain = () => {
  if (checkSent) return;
  checkSent = true;
  void spaka.invoke("sandbox:check").finally(() => {
    checkSent = false;
  });
};

/** What stopped the sandbox and its repair, its own words, and Check again. */
function Help({ failed, checking }: { failed: SandboxFailed; checking: boolean }) {
  const s = t.sandbox;
  const cause = s.causes[failed.cause];
  const [copied, setCopied] = useState(false);
  return (
    <div data-testid="sandbox-help" data-cause={failed.cause} className="flex flex-col gap-2.5">
      <p className="font-medium">{cause.title}</p>
      <p className="leading-snug">{cause.fix}</p>
      {failed.cause !== "namespaces" && (
        <div className="flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1">
          <code className="min-w-0 flex-1 break-all font-mono text-xs">{REINSTALL}</code>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 shrink-0"
            tip={s.copyTip}
            onClick={() =>
              void navigator.clipboard.writeText(REINSTALL).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
            }
          >
            {copied ? <Check /> : <Copy />}
            {copied ? s.copied : s.copy}
          </Button>
        </div>
      )}
      <p className="text-xs leading-snug text-muted-foreground">
        {s.said} <code className="font-mono break-all">{failed.words}</code>
      </p>
      <div className="flex justify-end">
        <Button
          type="button"
          data-testid="sandbox-check"
          tip={s.checkAgainTip}
          // Not disabled while it checks, so that the focus stays on it.
          aria-disabled={checking}
          className={cn(checking && "cursor-default opacity-50 hover:bg-primary")}
          onClick={() => checking || checkAgain()}
        >
          {checking && <Loader2 className="animate-spin" />}
          {checking ? s.checking : s.checkAgain}
        </Button>
      </div>
    </div>
  );
}

/** The start screen when the sandbox does not start; the websites stay in the sidebar. */
export function SandboxPanel({
  failed,
  checking,
  sidebarOpen,
  onExpandSidebar,
  othersWaiting,
}: {
  failed: SandboxFailed;
  checking: boolean;
  sidebarOpen: boolean;
  onExpandSidebar: () => void;
  othersWaiting: boolean;
}) {
  return (
    <section data-testid="sandbox-panel" className="relative flex min-w-0 flex-1 flex-col bg-background">
      <div
        className={cn(
          "drag-region flex h-13 shrink-0 items-center gap-2 overlay:pr-controls-4",
          sidebarOpen ? "px-4" : "pr-4 pl-20 overlay:pl-controls-4",
        )}
      >
        {!sidebarOpen && <ExpandSidebarButton onClick={onExpandSidebar} waiting={othersWaiting} />}
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl px-10 pt-8 pb-10">
          <h1 className="text-xl font-semibold tracking-tight">{t.sandbox.title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t.sandbox.lead}</p>
          <div className="mt-5 rounded-xl border bg-card p-4 text-sm">
            <Help failed={failed} checking={checking} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Over the message box of a website or app: the same, in one line, and the explanation on demand. */
export function SandboxBar({ failed, checking }: { failed: SandboxFailed; checking: boolean }) {
  const open = useSandboxHelpOpen();
  // The sandbox back, or the website closed: the explanation goes with the bar.
  useEffect(() => closeHelp, []);
  return (
    <>
      <div
        data-testid="sandbox-bar"
        role="status"
        className="flex items-center gap-2.5 rounded-t-xl border border-b-0 border-warning/40 bg-warning-muted py-2 pr-2 pl-3 text-[13px]"
      >
        <TriangleAlert className="size-4 shrink-0 text-warning" />
        <span className="flex-1">{t.sandbox.bar}</span>
        <Button
          type="button"
          size="sm"
          data-testid="sandbox-how"
          tip={t.sandbox.howToFixTip}
          onClick={() => setHelpOpen(true)}
        >
          {t.sandbox.howToFix}
        </Button>
      </div>
      {open && <SandboxDialog failed={failed} checking={checking} onClose={closeHelp} />}
    </>
  );
}

/** The explanation over the window; Escape, its close button or a click outside closes it. */
function SandboxDialog({
  failed,
  checking,
  onClose,
}: {
  failed: SandboxFailed;
  checking: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The focus goes into the explanation, and back to what opened it once closed.
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLElement>("[data-testid=sandbox-check]")?.focus();
    // Escape closes this alone, not the sidebar's drawer behind it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      opener?.focus();
    };
    // Once, as it opens: the app's renders in between move no focus.
  }, [onClose]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a click outside is for the pointer; Escape and the close button do the same from the keyboard
    <div
      className="no-drag fixed inset-0 z-30 flex items-center justify-center bg-scrim p-6"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.sandbox.title}
        data-testid="sandbox-dialog"
        ref={dialog}
        className="flex w-full max-w-[520px] flex-col gap-3 rounded-xl border bg-popover p-5 text-[13px] text-popover-foreground shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-2">
          <Tip text={t.sandbox.close}>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.sandbox.close}
              className={cn(
                "group flex size-3.5 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
                CLOSE_BUTTON,
              )}
            >
              <X className={cn("size-2.5 opacity-0 group-hover:opacity-100", CLOSE_CROSS)} strokeWidth={3} />
            </button>
          </Tip>
          <h2 className="text-[15px] font-semibold">{t.sandbox.title}</h2>
        </div>
        <p className="leading-snug text-muted-foreground">{t.sandbox.lead}</p>
        <Help failed={failed} checking={checking} />
      </div>
    </div>
  );
}
