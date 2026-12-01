// What the Publish dialog's ways of publishing online share (Q582): the real
// steps of the build and of the upload, the success with the address and a QR
// code, the link copied, and when the website was published.
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderSVG } from "uqr";
import { spaka } from "../lib/bridge";
import { QR_GROUND } from "../lib/colors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

const s = t.export.spaka;

/** The real steps under way, the last one started running and those before it done; with Cancel. */
export function StepList<Step extends string>({
  prefix,
  title,
  note,
  order,
  progress,
  labels,
  counts,
  notes,
  compact,
  onCancel,
}: {
  /** Smaller, in the Publish button's popover (Q591). */
  compact?: boolean;
  /** The test ids' prefix: "spaka", "github". */
  prefix: string;
  title: string;
  note: string;
  order: Step[];
  progress: Partial<Record<Step, { done: number; total: number }>>;
  labels: Record<Step, string>;
  /** What a step counts: "pages", "files". */
  counts: Partial<Record<Step, string>>;
  /** A step's note while it is not done: "about a minute". */
  notes?: Partial<Record<Step, string>>;
  onCancel: () => void;
}) {
  const current = order.filter((step) => progress[step]).at(-1);
  const at = current ? order.indexOf(current) : -1;
  return (
    <section className={cn("flex flex-col", compact ? "gap-3" : "gap-4")} data-testid={`${prefix}-publishing`}>
      <div>
        <h2 className={cn("font-semibold", compact ? "text-sm" : "text-lg")}>{title}</h2>
        <p className={cn("mt-1 text-muted-foreground", compact ? "text-xs" : "text-sm")}>{note}</p>
      </div>
      <ol className={cn("flex flex-col", compact ? "gap-2" : "gap-2.5")}>
        {order
          .filter((step) => step !== "modules" || progress[step])
          .map((step) => {
            const p = progress[step];
            const done = order.indexOf(step) < at;
            const running = step === current;
            const waiting = !p;
            const count = counts[step];
            return (
              <li
                key={step}
                data-testid={`${prefix}-step`}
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
                  <span className="flex-1">{labels[step]}</span>
                  {count && p && (p.total > 0 || running) && (
                    <span className="text-xs text-muted-foreground">
                      {running && p.total
                        ? s.of(p.done, p.total)
                        : `${p.total} ${p.total === 1 ? count.replace(/s$/, "") : count}`}
                    </span>
                  )}
                  {notes?.[step] && !done && <span className="text-xs text-muted-foreground">{notes[step]}</span>}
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
          data-testid={`${prefix}-cancel-publish`}
          onClick={onCancel}
        >
          {s.cancel}
        </Button>
      </div>
    </section>
  );
}

/** The success: the address, opened or copied, and a QR code to see it on a phone. */
export function Success({ url, onDone, prefix = "spaka" }: { url: string; onDone: () => void; prefix?: string }) {
  const parsed = new URL(url);
  const shown = `${parsed.host}${parsed.pathname.replace(/\/$/, "")}`;
  const qr = useMemo(() => renderSVG(url, { border: 1 }), [url]);
  return (
    <section className="flex flex-col items-center gap-4 text-center" data-testid={`${prefix}-success`}>
      <span className="flex size-12 items-center justify-center rounded-full bg-success/15 text-success">
        <Check className="size-6" strokeWidth={3} />
      </span>
      <div>
        <h2 className="text-lg font-semibold">{s.online}</h2>
        <p className="mt-1 break-all font-mono text-sm" data-testid={`${prefix}-url`}>
          {shown}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          tip={s.openSiteTip}
          data-testid={`${prefix}-open`}
          onClick={() => void spaka.invoke("app:open-link", url)}
        >
          <ExternalLink />
          {s.openSite}
        </Button>
        <CopyLink url={url} testid={`${prefix}-copy`} />
      </div>
      <div className="flex w-full items-center gap-4 rounded-lg border p-3 text-left">
        <span
          role="img"
          aria-label={s.qr(shown)}
          data-testid={`${prefix}-qr`}
          className={cn("size-20 shrink-0 rounded-md p-1 [&_svg]:size-full", QR_GROUND)}
          // biome-ignore lint/security/noDangerouslySetInnerHtml: uqr's own SVG of the website's address
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <div className="text-sm">
          <p className="font-medium">{s.phone}</p>
          <p className="text-muted-foreground">{s.phoneHelp}</p>
        </div>
      </div>
      <Button variant="outline" className="w-full" tip={s.doneTip} data-testid={`${prefix}-done`} onClick={onDone}>
        {s.done}
      </Button>
    </section>
  );
}

export function CopyLink({ url, small, testid = "spaka-copy" }: { url: string; small?: boolean; testid?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      variant="outline"
      size={small ? "sm" : "default"}
      tip={s.copyTip}
      data-testid={testid}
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

/** "2 hours ago", in the product's English. */
export function ago(at: string): string {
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
