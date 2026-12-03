// A published record of a collected datasource in the page's place (Q651,
// version D2): every field in the definition's order, changeable as in a
// database editor, the maker's fields marked as not on the form; each change
// saved on the published site through the management API. The arrows go
// through the records of the list beside it, Escape shows the page again.
import { Check, ChevronDown, ChevronUp, EyeOff, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ContentField } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import type { ShownRecord } from "../lib/shown-record";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { when } from "./CollectedView";
import { FieldInput, fieldLabel, WRITE_AFTER } from "./ContentTab";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

/** A choice among this many at most is a row of buttons, one click away. */
const SEGMENTED = 4;
/** Kinds written as one changes them, without waiting for typing to stop. */
const AT_ONCE = new Set<ContentField["kind"]>(["choice", "boolean", "date"]);
/** Kinds taller than one line: their label stays at the top. */
const TALL = new Set<ContentField["kind"]>(["markdown", "list", "links"]);

export function RecordPane({ shown }: { shown: ShownRecord }) {
  const { ds, records, id } = shown;
  const index = records.findIndex((r) => r.id === id);
  const record = records[index];
  const [values, setValues] = useState<Record<string, unknown>>(record?.fields ?? {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  // What is still to write, and for which record: a change is saved for the record it was made on.
  const pending = useRef(new Map<string, unknown>());
  const owner = useRef(id);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const current = useRef(shown);
  current.current = shown;

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!pending.current.size) return;
    const fields = Object.fromEntries(pending.current);
    pending.current = new Map();
    setSaving(true);
    void spaka
      .invoke("content:set-published", ds.name, owner.current, fields)
      .then(() => setError(undefined))
      .catch((e) => setError(messageOf(e)))
      .finally(() => {
        setSaving(false);
        current.current.changed();
      });
  }, [ds.name]);

  // Another record: what was typed on the one before is saved first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on another record only
  useEffect(() => {
    owner.current = id;
    setError(undefined);
    setConfirming(false);
    return flush;
  }, [id]);
  // Read again once saved, or changed elsewhere: shown unless the maker is typing.
  useEffect(() => {
    if (record && !pending.current.size) setValues(record.fields);
  }, [record]);

  const change = (field: ContentField, value: unknown) => {
    setValues((v) => ({ ...v, [field.name]: value }));
    pending.current.set(field.name, value);
    clearTimeout(timer.current);
    if (AT_ONCE.has(field.kind)) flush();
    else timer.current = setTimeout(flush, WRITE_AFTER);
  };

  const go = useCallback((step: -1 | 1) => {
    const at = current.current.records.findIndex((r) => r.id === current.current.id);
    const next = current.current.records[at + step];
    if (next) current.current.open(next.id);
  }, []);
  const close = useCallback(() => current.current.open(undefined), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement;
      const typing = !!target.closest?.("input, textarea, select, [contenteditable]");
      if (event.key === "Escape") {
        if (typing) target.blur();
        else close();
        return;
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        go(event.key === "ArrowUp" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, close]);

  if (!record) return null;
  const titleField = ds.fields.find((f) => f.kind === "text")?.name;
  const title = String((titleField && values[titleField]) || "") || t.content.collected.noTitle;
  const remove = () => {
    setConfirming(false);
    const next = records[index + 1] ?? records[index - 1];
    void spaka
      .invoke("content:delete-published", ds.name, record.id)
      .then(() => {
        pending.current = new Map();
        current.current.open(next?.id);
        current.current.changed();
      })
      .catch((e) => setError(messageOf(e)));
  };

  return (
    <main data-testid="record-pane" data-id={record.id} className="flex min-w-0 flex-1 flex-col bg-muted/40">
      <div className="drag-region flex h-13 shrink-0 items-center gap-2 border-b bg-background px-3 win:pr-36">
        <span className="truncate text-xs text-muted-foreground">{ds.label}</span>
        <span className="text-xs text-muted-foreground">·</span>
        <span data-testid="record-position" className="shrink-0 text-xs text-muted-foreground">
          {t.content.collected.record.position(index + 1, records.length)}
        </span>
        <div className="no-drag flex items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={index <= 0}
            tip={t.content.collected.record.previous}
            data-testid="record-previous"
            onClick={() => go(-1)}
          >
            <ChevronUp />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={index >= records.length - 1}
            tip={t.content.collected.record.next}
            data-testid="record-next"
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
          tip={t.content.collected.record.backTip}
          data-testid="record-close"
          onClick={close}
        >
          <X />
          {t.content.collected.record.back}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-7">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          <div className="flex flex-col gap-0.5">
            <h1 className="truncate text-xl font-semibold">{title}</h1>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{t.content.collected.sent(when(record.submitted))}</span>
              {record.status === "pending" && (
                <>
                  <span className="rounded bg-warning-muted px-1.5 py-0.5 text-[10px] font-medium text-warning">
                    {t.content.collected.pending}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    tip={t.content.collected.approveTip}
                    data-testid="record-pane-approve"
                    onClick={() =>
                      void spaka
                        .invoke("content:approve", ds.name, record.id)
                        .then(() => current.current.changed())
                        .catch((e) => setError(messageOf(e)))
                    }
                  >
                    <Check />
                    {t.content.collected.record.approve}
                  </Button>
                </>
              )}
            </div>
          </div>
          <div className="grid grid-cols-[170px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 text-[13px]">
            {ds.fields.map((field) => {
              const label = fieldLabel(field);
              const value = values[field.name];
              return (
                <div key={field.name} className="contents" data-testid="record-field" data-name={field.name}>
                  <span
                    className={cn(
                      "flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted-foreground",
                      TALL.has(field.kind) && "self-start pt-1.5",
                    )}
                  >
                    {label}
                    {field.required ? " *" : ""}
                    {field.private && (
                      <Tip text={t.content.collected.record.notOnFormTip}>
                        <span
                          data-testid="not-on-form"
                          className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-px text-[10px] font-medium text-primary"
                        >
                          <EyeOff className="size-2.5" />
                          {t.content.collected.record.notOnForm}
                        </span>
                      </Tip>
                    )}
                  </span>
                  {field.kind === "choice" && (field.choices?.length ?? 0) <= SEGMENTED ? (
                    <fieldset
                      aria-label={label}
                      data-testid={`field-${field.name}`}
                      className="grid max-w-80 auto-cols-fr grid-flow-col rounded-lg bg-muted p-0.5"
                    >
                      {(field.choices ?? []).map((choice) => (
                        <Tip key={choice} text={t.content.collected.record.choose(label, choice)}>
                          <button
                            type="button"
                            aria-pressed={value === choice}
                            data-value={choice}
                            // A second click clears a choice the form does not require.
                            onClick={() => change(field, value === choice && !field.required ? null : choice)}
                            className={cn(
                              "h-6.5 truncate rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground",
                              value === choice && "bg-background text-foreground shadow-sm",
                            )}
                          >
                            {choice}
                          </button>
                        </Tip>
                      ))}
                    </fieldset>
                  ) : (
                    <FieldInput bare field={field} value={value} disabled={false} onChange={(v) => change(field, v)} />
                  )}
                </div>
              );
            })}
          </div>
          {error ? (
            <p data-testid="record-pane-error" className="text-xs text-destructive">
              {error}
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {saving ? t.content.collected.record.saving : t.content.collected.record.savedNote}
            </p>
          )}
          <div className="flex items-center gap-3">
            {confirming ? (
              <div data-testid="record-pane-confirm" className="flex items-center gap-2 text-xs">
                <span className="text-destructive">{t.content.collected.deleteForGood}</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  tip={t.content.collected.deleteForGoodTip}
                  data-testid="record-pane-delete-for-good"
                  onClick={remove}
                >
                  {t.content.collected.delete}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  tip={t.content.collected.keepTip}
                  onClick={() => setConfirming(false)}
                >
                  {t.content.collected.cancel}
                </Button>
              </div>
            ) : (
              <>
                <span className="text-[11px] text-muted-foreground">{t.content.collected.record.keys}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive"
                  tip={t.content.collected.deleteForGoodTip}
                  data-testid="record-pane-delete"
                  onClick={() => setConfirming(true)}
                >
                  <Trash2 />
                  {t.content.collected.delete}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
