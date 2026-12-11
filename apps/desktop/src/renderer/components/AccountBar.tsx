import { Loader2, TriangleAlert } from "lucide-react";
import { type AgentStatus, accountConnected, accountOf } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { quotaTime } from "../lib/quota";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { AgyCancel, AgySignInDetail, agyBusy, agyLine } from "./AgySignIn";
import { Button } from "./ui/button";

/** Whether the model's account is not connected or has trouble: the bar shows. */
export function accountBarShown(status: AgentStatus, model: string): boolean {
  const account = accountOf(model);
  return !accountConnected(status, account) || !!status.trouble?.[account];
}

/**
 * Over the message box, while the model's account is not connected or has
 * trouble (Q775): what is wrong and its fix. Sending waits until it is fixed.
 */
export function AccountBar({
  status,
  model,
  modelName,
  className,
}: {
  status: AgentStatus;
  model: string;
  modelName: string;
  className?: string;
}) {
  const tr = t.trouble;
  const account = accountOf(model);
  const trouble = status.trouble?.[account];
  const connected = accountConnected(status, account);
  if (!accountBarShown(status, model)) return null;
  const name = t.accounts.names[account];
  const waiting =
    (account === "claude" && status.auth === "signing-in") || (account === "chatgpt" && status.chatgpt.signingIn);
  const agy = account === "antigravity" && agyBusy(status);
  const gcloud = account === "vertex" && !!status.vertexGcloud && trouble === "ended";
  const settings = () => void spaka.invoke("settings:open", "agent");
  const check = () => void spaka.invoke("agent:check-accounts");
  const signInAgain = () =>
    void (account === "chatgpt"
      ? spaka.invoke("agent:chatgpt-sign-in")
      : account === "antigravity"
        ? spaka.invoke("agent:antigravity-sign-in")
        : spaka.invoke("agent:sign-in", status.method?.includes("console") ? "console" : "claudeai"));

  let text: string;
  let action: { label: string; tip: string; run: () => void } | undefined;
  if (!connected) {
    text = `${tr.bar.missing(modelName)} ${tr.bar.orOther}`;
    action = { label: tr.connect, tip: tr.connectTip, run: settings };
  } else if (trouble === "unreachable") {
    text = tr.bar.unreachable(tr.providers[account]);
    action = { label: tr.tryAgain, tip: tr.tryAgainTip, run: check };
  } else if (trouble === "refused") {
    text = `${tr.bar.refused(name)} ${tr.bar.orOther}`;
    action = { label: tr.replaceKey, tip: tr.replaceKeyBarTip, run: settings };
  } else if (trouble === "quota") {
    // Q807: the hour it comes back, and no button: the bar goes by itself then.
    const time = quotaTime(status.antigravity.quotaUntil);
    text = `${time ? tr.bar.quota(time) : tr.bar.quotaNow} ${tr.bar.orOther}`;
  } else if (gcloud) {
    text = tr.bar.endedGcloud;
    action = { label: tr.checkAgain, tip: tr.checkAgainTip, run: check };
  } else {
    text = `${tr.bar.ended(name)} ${tr.bar.orOther}`;
    // Claude on a key, or Vertex AI on its express key, is fixed in the settings.
    action =
      account === "claude" || account === "chatgpt" || account === "antigravity"
        ? { label: tr.signInAgain, tip: tr.signInAgainTip(name), run: signInAgain }
        : { label: tr.connect, tip: tr.connectTip, run: settings };
  }

  return (
    <div
      data-testid="account-bar"
      data-trouble={trouble ?? "missing"}
      role="status"
      className={cn(
        "flex items-center gap-2.5 rounded-t-xl border border-b-0 py-2 pr-2 pl-3 text-[13px]",
        trouble === "refused" ? "border-destructive/30 bg-destructive/5" : "border-warning/40 bg-warning-muted",
        className,
      )}
    >
      {agy ? (
        // Signing in again: the same detail as in its row (Q805), Google's page or a code.
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
            <span className="flex-1">{agyLine(status)}</span>
            <AgyCancel status={status} />
          </div>
          <AgySignInDetail status={status} prefix="bar" className="pl-[1.625rem]" />
        </div>
      ) : waiting ? (
        <>
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
          <span className="flex-1">{t.signIn.waiting}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            tip={t.signIn.cancelTip}
            onClick={() => void spaka.invoke(account === "chatgpt" ? "agent:chatgpt-cancel" : "agent:cancel-sign-in")}
          >
            {t.signIn.cancel}
          </Button>
        </>
      ) : (
        <>
          <TriangleAlert
            className={cn("size-4 shrink-0", trouble === "refused" ? "text-destructive" : "text-warning")}
          />
          <span className="flex-1">{text}</span>
          {action && (
            <Button type="button" size="sm" data-testid="account-bar-action" tip={action.tip} onClick={action.run}>
              {action.label}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
