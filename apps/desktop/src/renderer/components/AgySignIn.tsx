import { useState } from "react";
import type { AgentStatus } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

const MB = 1024 * 1024;

/**
 * Google AI's sign-in under way, the CLI's first download before it included
 * (Q805-Q806). A download a website's session waits for, with no sign-in, is
 * not one: Cancel would stop nothing.
 */
export function agyBusy(status: AgentStatus): boolean {
  return status.antigravity.signingIn;
}

/** What Google AI's row says while its sign-in is under way, in place of its description. */
export function agyLine(status: AgentStatus): string {
  const { download, awaitingCode, checkingCode } = status.antigravity;
  if (download)
    return t.signIn.agy.download(Math.round(download.received / MB), Math.max(1, Math.round(download.total / MB)));
  if (checkingCode) return t.signIn.agy.checkingCode;
  return awaitingCode ? t.signIn.agy.codeLead : t.signIn.waiting;
}

/** How Google AI's last sign-in ended, if it failed: a code refused says so. */
export function agyFailed(status: AgentStatus): string {
  return status.antigravity.codeRefused ? t.signIn.agy.codeRefused : t.signIn.agy.failed;
}

/** Cancel, beside the row's line: the download or the sign-in stops. */
export function AgyCancel({ status, testid }: { status: AgentStatus; testid?: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      data-testid={testid}
      tip={status.antigravity.download ? t.signIn.agy.cancelDownloadTip : t.signIn.cancelTip}
      onClick={() => void spaka.invoke("agent:antigravity-cancel")}
    >
      {t.signIn.cancel}
    </Button>
  );
}

/**
 * Under Google AI's row while it signs in (Q805-Q806, version A): the download's
 * bar; the links to open Google's page again or to use a code instead; or, with
 * a code, its field, Google's page to open and its address to copy.
 */
export function AgySignInDetail({
  status,
  prefix,
  className,
}: {
  status: AgentStatus;
  prefix: string;
  className?: string;
}) {
  const a = t.signIn.agy;
  const { download, awaitingCode, checkingCode, signInUrl } = status.antigravity;
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  if (download)
    return (
      <div className={className}>
        <div
          role="progressbar"
          aria-label={a.downloadLabel}
          aria-valuemin={0}
          aria-valuemax={download.total}
          aria-valuenow={download.received}
          data-testid={`${prefix}-antigravity-download`}
          className="h-1 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${Math.min(100, (download.received / Math.max(1, download.total)) * 100)}%` }}
          />
        </div>
      </div>
    );
  // The code given: nothing to do but wait for Google's answer, or cancel.
  if (checkingCode) return null;
  const link = "h-auto px-0 text-[13px] text-primary hover:bg-transparent hover:underline";
  if (awaitingCode)
    return (
      <form
        className={cn("space-y-2", className)}
        onSubmit={(event) => {
          event.preventDefault();
          if (code.trim()) void spaka.invoke("agent:antigravity-code", code.trim()).then(() => setCode(""));
        }}
      >
        <div className="flex items-center gap-2">
          <input
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={a.codePlaceholder}
            aria-label={a.codeLabel}
            data-testid={`${prefix}-antigravity-code`}
            className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono text-xs outline-none focus:ring-[3px] focus:ring-ring/30"
          />
          <Button
            size="sm"
            type="submit"
            disabled={!code.trim()}
            data-testid={`${prefix}-antigravity-continue`}
            tip={a.continueTip}
          >
            {a.continue}
          </Button>
        </div>
        {signInUrl && (
          <div className="flex flex-wrap gap-x-4">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={link}
              tip={a.openCodePageTip}
              onClick={() => void spaka.invoke("agent:antigravity-open-page")}
            >
              {a.openCodePage}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={link}
              tip={a.copyAddressTip}
              onClick={() =>
                void navigator.clipboard.writeText(signInUrl).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
            >
              {copied ? a.copied : a.copyAddress}
            </Button>
          </div>
        )}
      </form>
    );
  return (
    <div className={cn("flex flex-wrap gap-x-4", className)}>
      {signInUrl && (
        <Button
          size="sm"
          variant="ghost"
          className={link}
          data-testid={`${prefix}-antigravity-open-page`}
          tip={a.openPageTip}
          onClick={() => void spaka.invoke("agent:antigravity-open-page")}
        >
          {a.openPage}
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        className={link}
        data-testid={`${prefix}-antigravity-use-code`}
        tip={a.useCodeTip}
        onClick={() => void spaka.invoke("agent:antigravity-sign-in", true)}
      >
        {a.useCode}
      </Button>
    </div>
  );
}
