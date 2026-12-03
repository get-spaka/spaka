// The e-mails the website's server modules sent in the preview, in the
// Content tab (Q660, version A): kept by Spaka, none sent; each with its
// subject, recipients and time, opened in the page's place.
import { ChevronLeft, ChevronRight, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import type { KeptMail } from "../../shared/ipc";
import { showMail } from "../lib/shown-mail";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { when } from "./CollectedView";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

/** The E-mails entry of the Content tab's list, once a module sent one. */
export function MailsEntry({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <ul className="-mx-2">
      <li className="flex items-center">
        <Tip text={t.content.mails.openTip}>
          <button
            type="button"
            data-testid="mails-entry"
            onClick={onOpen}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
          >
            <Mail className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">{t.content.mails.label}</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{t.content.mails.count(count)}</span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </Tip>
      </li>
    </ul>
  );
}

export function MailsView({ mails, onBack, onClear }: { mails: KeptMail[]; onBack: () => void; onClear: () => void }) {
  const [open, setOpen] = useState<string>();
  // The e-mail opened is shown in the page's place, as long as it is listed.
  useEffect(() => {
    showMail(open && mails.some((m) => m.id === open) ? { mails, id: open, open: setOpen } : null);
  }, [mails, open]);
  useEffect(() => () => showMail(null), []);

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        <Button variant="ghost" size="icon-sm" onClick={onBack} tip={t.content.backTip} data-testid="content-back">
          <ChevronLeft />
        </Button>
        <h2 className="min-w-0 truncate text-sm font-medium">{t.content.mails.label}</h2>
        <span className="text-xs text-muted-foreground">{mails.length}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={mails.length === 0}
            tip={t.content.mails.clearTip}
            data-testid="mails-clear"
            onClick={onClear}
          >
            {t.content.mails.clear}
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <p className="mb-2 text-xs text-muted-foreground">{t.content.mails.caption}</p>
        {mails.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.content.mails.none}</p>
        ) : (
          <ul className="-mx-2" data-testid="mails">
            {mails.map((mail) => (
              <li key={mail.id}>
                <Tip text={t.content.mails.openMail}>
                  <button
                    type="button"
                    data-testid="mail"
                    data-id={mail.id}
                    aria-current={open === mail.id || undefined}
                    onClick={() => setOpen(open === mail.id ? undefined : mail.id)}
                    className={cn(
                      "flex w-full min-w-0 flex-col gap-0.5 rounded-md px-2 py-2 text-left hover:bg-accent",
                      open === mail.id && "bg-accent",
                    )}
                  >
                    <span className="flex w-full items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{mail.subject}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{when(mail.at)}</span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{t.content.mails.to(mail.to)}</span>
                  </button>
                </Tip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
