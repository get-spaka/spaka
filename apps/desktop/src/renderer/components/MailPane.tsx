// An e-mail the preview kept, in the page's place (Q660, version A): its
// From, To and Subject above the message as written, its HTML in a frame of
// its own with no script and no access to the interface, its links opened in
// the maker's browser. The arrows go through the e-mails of the list beside
// it, Escape shows the page again.
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import type { ShownMail } from "../lib/shown-mail";
import { t } from "../lib/strings";
import { when } from "./CollectedView";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

export function MailPane({ shown }: { shown: ShownMail }) {
  const { mails, id } = shown;
  const index = mails.findIndex((m) => m.id === id);
  const mail = mails[index];
  const current = useRef(shown);
  current.current = shown;

  const go = useCallback((step: -1 | 1) => {
    const at = current.current.mails.findIndex((m) => m.id === current.current.id);
    const next = current.current.mails[at + step];
    if (next) current.current.open(next.id);
  }, []);
  const close = useCallback(() => current.current.open(undefined), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement;
      if (target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") close();
      else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        go(event.key === "ArrowUp" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, close]);

  if (!mail) return null;
  const head: [string, string, string][] = [
    ["from", t.content.mails.from, mail.from ?? t.content.mails.noFrom],
    ["to", t.content.mails.toLabel, mail.to.join(", ")],
    ...(mail.replyTo ? [["reply-to", t.content.mails.replyTo, mail.replyTo] as [string, string, string]] : []),
  ];
  return (
    <main data-testid="mail-pane" data-id={mail.id} className="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/40">
      <div className="drag-region flex h-13 shrink-0 items-center gap-2 border-b bg-background px-3 overlay:pr-controls-3">
        <span className="truncate text-xs text-muted-foreground">{t.content.mails.label}</span>
        <span className="text-xs text-muted-foreground">·</span>
        <span data-testid="mail-position" className="shrink-0 text-xs text-muted-foreground">
          {t.content.mails.position(index + 1, mails.length)}
        </span>
        <div className="no-drag flex items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={index <= 0}
            tip={t.content.mails.previous}
            data-testid="mail-previous"
            onClick={() => go(-1)}
          >
            <ChevronUp />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={index >= mails.length - 1}
            tip={t.content.mails.next}
            data-testid="mail-next"
            onClick={() => go(1)}
          >
            <ChevronDown />
          </Button>
        </div>
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          className="no-drag"
          tip={t.content.mails.backTip}
          data-testid="mail-close"
          onClick={close}
        >
          <X />
          {t.content.mails.back}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-7">
        <div className="mx-auto flex w-full max-w-[640px] flex-col overflow-hidden rounded-lg border bg-background shadow-sm">
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-b px-5 py-4 text-[13px]">
            {head.map(([key, label, value]) => (
              <div key={key} className="contents" data-testid={`mail-${key}`}>
                <span className="text-muted-foreground">{label}</span>
                <span className="min-w-0 break-words">{value}</span>
              </div>
            ))}
            <span className="text-muted-foreground">{t.content.mails.subject}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span data-testid="mail-subject" className="font-medium">
                {mail.subject}
              </span>
              <Tip text={t.content.mails.keptTip}>
                <span
                  data-testid="mail-kept"
                  className="rounded bg-primary/10 px-1.5 py-px text-[10px] font-medium text-primary"
                >
                  {t.content.mails.kept}
                </span>
              </Tip>
              <span className="text-xs text-muted-foreground">{when(mail.at)}</span>
            </span>
          </div>
          {mail.html ? (
            <iframe
              key={mail.id}
              data-testid="mail-html"
              title={mail.subject}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcDoc={`<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{margin:0;padding:20px;font:14px/1.5 system-ui,sans-serif;color:#1a1a1a;background:#fff}</style>${mail.html}`}
              className="block h-[60vh] w-full border-0"
            />
          ) : (
            <pre data-testid="mail-text" className="whitespace-pre-wrap break-words px-5 py-4 font-sans text-sm">
              {mail.text}
            </pre>
          )}
        </div>
      </div>
    </main>
  );
}
