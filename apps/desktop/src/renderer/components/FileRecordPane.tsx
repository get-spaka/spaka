// A record of the project's files, authored or a test record, in the page's
// place (Q713), as a published record is (Q651): the same bar and the same
// two columns. Each change is written half a second after typing stops;
// leaving the record makes its one version (Q162). A record with a page has
// Fields | Page in its bar: Page shows that page under the bar, ↑ ↓ going
// from one record's page to the next. A new test record is written when the
// maker saves it.
import { FileText, PanelTop, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ContentRecord } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { type ShownFile, showRecordPage } from "../lib/shown-record";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { WRITE_AFTER } from "./ContentTab";
import { FIELDS_GRID, FieldRow, RecordBar, useRecordKeys } from "./RecordPane";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

type Values = Record<string, unknown>;

export function FileRecordPane({ shown, page }: { shown: ShownFile; page: boolean }) {
  const { ds, working } = shown;
  const body = ds.body;
  const [record, setRecord] = useState<ContentRecord>();
  const [values, setValues] = useState<Values>({});
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<"saved" | "saving">();
  // What is still to write, the record's id once it has a file, and the writes in order.
  const pending = useRef(new Map<string, unknown>());
  const id = useRef(shown.id);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastWrite = useRef(0);
  const current = useRef(shown);
  current.current = shown;
  // A new test record is written when the maker saves it, not as they type.
  const onSave = !shown.id && ds.collected;

  const read = useCallback(() => {
    if (!id.current) return;
    void spaka
      .invoke("content:record", ds.name, id.current)
      .then((r) => {
        setRecord(r);
        if (!pending.current.size) setValues({ ...r.values, ...(body ? { [body]: r.body } : {}) });
      })
      .catch((e) => setError(messageOf(e)));
  }, [ds.name, body]);
  useEffect(() => {
    read();
    // Changed by someone else (the agent, a version brought back): read again, unless the maker is typing.
    return spaka.on("content:changed", () => {
      if (!pending.current.size && Date.now() - lastWrite.current > 1500) read();
    });
  }, [read]);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const changes = new Map(pending.current);
    pending.current.clear();
    if (!changes.size) return chain.current;
    setStatus("saving");
    chain.current = chain.current
      .then(async () => {
        lastWrite.current = Date.now();
        if (!id.current) {
          const added = await spaka.invoke("content:add", ds.name, Object.fromEntries(changes));
          id.current = added.id;
          current.current.opened(added.id);
          read();
        } else
          for (const [field, value] of changes)
            await spaka.invoke("content:set-value", ds.name, id.current, field, value);
        lastWrite.current = Date.now();
        setStatus("saved");
        setError(undefined);
      })
      .catch((e) => {
        setStatus(undefined);
        setError(messageOf(e));
      });
    return chain.current;
  }, [ds.name, read]);

  const change = (field: string, value: unknown) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (onSave) return;
    // A new record is written with everything typed so far.
    if (!id.current) for (const [k, v] of Object.entries({ ...values, [field]: value })) pending.current.set(k, v);
    else pending.current.set(field, value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), WRITE_AFTER);
  };

  // Leaving the record, for another one, the page or another tab: what is left is written, then its version (Q162).
  const flushing = useRef(flush);
  flushing.current = flush;
  useEffect(() => () => void flushing.current().then(() => spaka.invoke("content:leave")), []);

  const save = () => {
    for (const [k, v] of Object.entries(values)) pending.current.set(k, v);
    void flush().then(() => {
      if (id.current) current.current.open(undefined);
    });
  };

  const go = useCallback((step: -1 | 1) => {
    const { ids, open } = current.current;
    const at = id.current ? ids.indexOf(id.current) : -1;
    const next = at < 0 ? undefined : ids[at + step];
    if (next) open(next);
  }, []);
  const close = useCallback(() => current.current.open(undefined), []);
  useRecordKeys(go, close);

  // Page: the record's page under the bar, followed from one record to the next.
  const route = record?.route;
  useEffect(() => {
    if (!page) return;
    if (!route) {
      // A record without a page (yet): its fields.
      if (record || !id.current) showRecordPage(false);
      return;
    }
    void spaka.invoke("preview:set-view", "page").then(() => spaka.invoke("preview:navigate", route));
  }, [page, route, record]);

  const remove = () => {
    const at = id.current ? shown.ids.indexOf(id.current) : -1;
    const next = shown.ids[at + 1] ?? shown.ids[at - 1];
    const gone = id.current;
    if (!gone) return;
    // Nothing more is written to the record deleted.
    clearTimeout(timer.current);
    pending.current.clear();
    void chain.current
      .then(() => spaka.invoke("content:delete", ds.name, gone))
      .then(() => {
        current.current.deleted(title);
        current.current.open(next);
      })
      .catch((e) => setError(messageOf(e)));
  };

  const fields = ds.fields.filter((f) => f.name !== body);
  const bodyField = body ? ds.fields.find((f) => f.name === body) : undefined;
  const title =
    record || id.current
      ? String(values[ds.fields.find((f) => f.kind === "text")?.name ?? "title"] ?? "") || (id.current ?? "")
      : t.content.newRecord;
  const problems = record?.error ? [record.error] : (record?.problems ?? []);
  const index = id.current ? shown.ids.indexOf(id.current) : -1;

  return (
    <main
      data-testid="file-record-pane"
      data-id={id.current ?? undefined}
      data-view={page ? "page" : "fields"}
      className={cn("flex min-w-0 flex-col bg-muted/40", page ? "shrink-0" : "min-h-0 flex-1")}
    >
      <RecordBar
        label={ds.label}
        index={index}
        total={shown.ids.length}
        onGo={go}
        onClose={close}
        end={
          onSave ? (
            <Button
              size="sm"
              className="no-drag"
              disabled={working || status === "saving" || !Object.keys(values).length}
              onClick={save}
              tip={t.content.collected.saveTip}
              data-testid="record-save"
            >
              {t.content.collected.save}
            </Button>
          ) : (
            <span data-testid="record-status" className="shrink-0 text-[11px] text-muted-foreground">
              {status === "saving" ? t.content.saving : status === "saved" ? t.content.saved : ""}
            </span>
          )
        }
      >
        {route && (
          <div role="tablist" className="no-drag grid auto-cols-fr grid-flow-col rounded-lg bg-muted p-0.5">
            {(
              [
                [false, t.content.record.fields, t.content.record.fieldsTip, FileText],
                [true, t.content.record.page, t.content.record.pageTip, PanelTop],
              ] as const
            ).map(([on, label, tip, Icon]) => (
              <Tip key={label} text={tip}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={page === on}
                  data-testid={on ? "record-view-page" : "record-view-fields"}
                  onClick={() => showRecordPage(on)}
                  className={cn(
                    "flex h-6.5 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground [&_svg]:size-3.5",
                    page === on && "bg-background text-foreground shadow-sm",
                  )}
                >
                  <Icon />
                  {label}
                </button>
              </Tip>
            ))}
          </div>
        )}
      </RecordBar>
      <div className={cn("min-h-0 flex-1 overflow-y-auto px-8 py-7", page && "hidden")}>
        <fieldset
          data-testid="record-form"
          disabled={working}
          className="mx-auto flex w-full max-w-[560px] min-w-0 flex-col gap-5"
        >
          <div className="flex flex-col gap-0.5">
            <h1 className="truncate text-xl font-semibold">{title || t.content.newRecord}</h1>
            {working && <p className="text-xs text-muted-foreground">{t.content.busy}</p>}
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          {problems.length > 0 && record && (
            <div
              data-testid="record-problems"
              className="rounded-md border border-warning/40 bg-warning-muted p-3 text-xs"
            >
              <p className="font-medium">{record.error ? t.content.skipped : t.content.problems}</p>
              <ul className="mt-1 list-disc pl-4">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                tip={t.content.askFixTip}
                onClick={() => shown.onAsk(t.content.askFixMessage(record.file, problems))}
              >
                {t.content.askFix}
              </Button>
            </div>
          )}
          {!record?.error && (
            <div className={FIELDS_GRID}>
              {/* A test record's id is when it was sent: it is not renamed. */}
              {record && id.current && !ds.collected && (
                <RecordId
                  ds={ds.name}
                  id={id.current}
                  route={record.route}
                  onRenamed={(to) => {
                    id.current = to;
                    current.current.opened(to);
                    read();
                  }}
                  onError={setError}
                />
              )}
              {fields.map((field) => (
                <FieldRow
                  key={field.name}
                  field={field}
                  value={values[field.name]}
                  disabled={working}
                  onChange={(v) => change(field.name, v)}
                />
              ))}
              {bodyField && (
                <FieldRow
                  field={bodyField}
                  value={values[bodyField.name]}
                  disabled={working}
                  onChange={(v) => change(bodyField.name, v)}
                  tall
                />
              )}
            </div>
          )}
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-muted-foreground">{t.content.collected.record.keys}</span>
            {id.current && (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto text-destructive"
                tip={t.content.deleteTip}
                data-testid="record-pane-delete"
                onClick={remove}
              >
                <Trash2 />
                {t.content.record.delete}
              </Button>
            )}
          </div>
        </fieldset>
      </div>
    </main>
  );
}

/** The record's id, its page's address: changed on purpose, with what it breaks said (Q165). */
function RecordId({
  ds,
  id,
  route,
  onRenamed,
  onError,
}: {
  ds: string;
  id: string;
  route?: string;
  onRenamed: (id: string) => void;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState<string>();
  const save = () => {
    const to = editing?.trim();
    setEditing(undefined);
    if (!to || to === id) return;
    void spaka
      .invoke("content:leave")
      .then(() => spaka.invoke("content:rename", ds, id, to))
      .then((r) => onRenamed(r.id))
      .catch((e) => onError(messageOf(e)));
  };
  return (
    <div className="contents" data-testid="record-field" data-name="id">
      <span className={cn("text-muted-foreground", editing !== undefined && "self-start pt-1")}>{t.content.id}</span>
      {editing === undefined ? (
        <div className="flex min-w-0 items-center gap-2">
          <code data-testid="record-id" className="truncate rounded bg-muted px-1.5 py-0.5 text-xs">
            {route ?? id}
          </code>
          <Tip text={t.content.renameTip}>
            <button
              type="button"
              className="text-xs text-muted-foreground underline"
              onClick={() => setEditing(id)}
              data-testid="record-rename"
            >
              {t.content.rename}
            </button>
          </Tip>
        </div>
      ) : (
        <div className="min-w-0 space-y-1 text-xs">
          <div className="flex items-center gap-2">
            <input
              data-testid="record-id-input"
              value={editing}
              // biome-ignore lint/a11y/noAutofocus: shown because the maker clicked "Change"
              autoFocus
              onChange={(e) => setEditing(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") {
                  // Only the change is cancelled: the record stays open.
                  e.preventDefault();
                  setEditing(undefined);
                }
              }}
              className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono"
            />
            <Button size="sm" onClick={save} tip={t.content.renameSaveTip} data-testid="record-id-save">
              {t.content.renameSave}
            </Button>
            <Button size="sm" variant="ghost" tip={t.content.renameCancelTip} onClick={() => setEditing(undefined)}>
              {t.content.renameCancel}
            </Button>
          </div>
          {route && <p className="text-warning">{t.content.renameWarning(route)}</p>}
        </div>
      )}
    </div>
  );
}
