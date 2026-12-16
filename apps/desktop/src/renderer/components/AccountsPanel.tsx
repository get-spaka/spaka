import { AGENT_ACCOUNTS, type AgentStatus, accountConnected } from "../../shared/ipc";
import { quotaTime } from "../lib/quota";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { agyFailed } from "./AgySignIn";
import { ExpandSidebarButton } from "./UpdateNote";
import { AccountList } from "./Welcome";

/**
 * The start screen when no account works (Q774): its whole panel becomes the
 * welcome screen's list of accounts, the broken ones first with their fix; the
 * websites stay in the sidebar.
 */
export function AccountsPanel({
  status,
  sidebarOpen,
  onExpandSidebar,
  othersWaiting,
}: {
  status: AgentStatus;
  sidebarOpen: boolean;
  onExpandSidebar: () => void;
  othersWaiting: boolean;
}) {
  const tr = t.trouble;
  const broken = AGENT_ACCOUNTS.filter((a) => {
    const trouble = status.trouble?.[a];
    return accountConnected(status, a) && (trouble === "ended" || trouble === "refused");
  });
  // Google AI's quota used up beside another account's trouble: none works right now (Q807).
  const quotaToo =
    !!broken.length && accountConnected(status, "antigravity") && status.trouble?.antigravity === "quota";
  const one = broken.length === 1 && !quotaToo ? broken[0] : undefined;
  const name = one && t.accounts.names[one];
  const refused = one && status.trouble?.[one] === "refused";
  // Google AI's plan with its quota used up (Q807), its only account: it comes back at its time.
  const quota = !broken.length && accountConnected(status, "antigravity") && status.trouble?.antigravity === "quota";
  const [title, lead, foot] = quota
    ? [tr.quotaTitle, tr.quotaLead(quotaTime(status.antigravity.quotaUntil)), undefined]
    : !broken.length
      ? [tr.noneTitle, tr.noneLead, tr.noneFoot]
      : name
        ? refused
          ? [tr.refusedTitle(name), tr.refusedLead(name), undefined]
          : [tr.endedTitle(name), tr.endedLead(name), undefined]
        : [tr.manyTitle, tr.manyLead, undefined];
  return (
    <section data-testid="accounts-panel" className="relative flex min-w-0 flex-1 flex-col bg-background">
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
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{lead}</p>
          {(status.signInFailed || status.chatgpt.failed) && (
            <p className="mt-3 text-sm text-destructive">{t.signIn.failed}</p>
          )}
          {status.antigravity.failed && <p className="mt-3 text-sm text-destructive">{agyFailed(status)}</p>}
          <AccountList status={status} prefix="accounts" className="mt-5" heading="h2" />
          {foot && <p className="mt-3 text-[13px] text-muted-foreground">{foot}</p>}
        </div>
      </div>
    </section>
  );
}
