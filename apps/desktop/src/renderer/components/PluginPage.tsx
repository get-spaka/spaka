// The website's plugins in its settings (Q656, Q661, version C): the Plugins
// group lists each with where it stands, a pill and a chevron; a click opens
// its page in the settings, with Back, and the same groups for every plugin:
// its Settings (Q664), its Secrets, those kept by Spaka from the website's
// server marked (Q662), and its State, read by running its setup module
// (Q663), with the actions it offers and the DNS records it needs, shown at
// once when the maker must copy them, on demand otherwise. Remove it, last.
import { ChevronLeft, ChevronRight, Copy, Lock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PackageInfo, PluginSetupState, PluginStateKind } from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Group, Push, Row } from "../settings/ui";
import { SecretValue } from "./SecretValue";
import { Tip } from "./ui/tip";

const PILL: Record<PluginStateKind, string> = {
  ready: "bg-muted text-success",
  waiting: "bg-muted text-muted-foreground",
  missing: "bg-warning-muted text-warning",
  failed: "bg-destructive/10 text-destructive",
};

function Pill({ kind, children, testid }: { kind: PluginStateKind; children: React.ReactNode; testid?: string }) {
  return (
    <span
      data-testid={testid}
      data-state={kind}
      className={cn("shrink-0 rounded-full px-2 py-px text-[11px] whitespace-nowrap", PILL[kind])}
    >
      {children}
    </span>
  );
}

/** Where a plugin stands in the list: its required secrets first, then what its setup said when last read. */
function standing(pkg: PackageInfo): { kind: PluginStateKind; text: string } | undefined {
  const plugin = pkg.plugin!;
  const missing = plugin.secrets.filter((s) => !s.optional && !s.set).length;
  if (missing) return { kind: "missing", text: t.packages.plugins.secretsMissing(missing) };
  if (plugin.last) return { kind: plugin.last.state, text: t.packages.plugins.states[plugin.last.state] };
  return plugin.setup ? undefined : { kind: "ready", text: t.packages.plugins.states.ready };
}

const date = (at: string) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const time = (at: string) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function PluginsGroup({
  plugins,
  caption,
  onOpen,
}: {
  plugins: PackageInfo[];
  caption: React.ReactNode;
  onOpen: (name: string) => void;
}) {
  const p = t.packages.plugins;
  return (
    <Group title={p.title} caption={caption} testid="site-plugins">
      {plugins.map((pkg) => {
        const stands = standing(pkg);
        return (
          <Tip key={pkg.name} text={p.open(pkg.name)}>
            <button
              type="button"
              data-testid="plugin-open"
              data-name={pkg.name}
              onClick={() => onOpen(pkg.name)}
              className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[13px]" data-testid="package" data-name={pkg.name} data-plugin="true">
                  {pkg.name} <span className="text-muted-foreground">{pkg.version ?? t.packages.notInstalled}</span>
                </span>
                <span className="text-[11px] leading-snug text-muted-foreground">
                  {pkg.plugin!.gives.replace(/\.$/, "")}
                </span>
              </span>
              {stands && (
                <Pill kind={stands.kind} testid="plugin-standing">
                  {stands.text}
                </Pill>
              )}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </Tip>
        );
      })}
    </Group>
  );
}

export function PluginPage({ projectId, name, onBack }: { projectId: string; name: string; onBack: () => void }) {
  const p = t.packages.plugins;
  const [pkg, setPkg] = useState<PackageInfo>();
  const [state, setState] = useState<PluginSetupState>();
  // From the start: the page reads its state as soon as it opens, its actions waiting for that read
  // rather than offered, for a moment, on the state read before.
  const [reading, setReading] = useState(true);
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [recordsShown, setRecordsShown] = useState(false);

  const load = useCallback(
    () =>
      void spaka.invoke("packages:list").then((list) => {
        const found = list.find((l) => l.name === name && l.plugin);
        if (found) setPkg(found);
        else onBack();
      }),
    [name, onBack],
  );
  // Each read numbered: the last one asked is shown, and ends the reading, so that an earlier one that
  // answers after it, the page's own read at its opening while an action runs, never replaces it.
  const reads = useRef(0);
  const read = useCallback((work: () => Promise<PluginSetupState>) => {
    const n = ++reads.current;
    const last = () => n === reads.current;
    setReading(true);
    setError(undefined);
    work()
      .then((answer) => last() && setState(answer))
      .catch((e) => last() && setError(messageOf(e)))
      .finally(() => last() && setReading(false));
  }, []);
  useEffect(() => {
    load();
    const off = [
      spaka.on("packages:changed", (id) => id === projectId && load()),
      spaka.on("secrets:changed", (id) => id === projectId && load()),
    ];
    return () => {
      for (const stop of off) stop();
    };
  }, [projectId, load]);
  // Where it stands, read once its page opens.
  const hasSetup = !!pkg?.plugin?.setup;
  useEffect(() => {
    if (hasSetup) read(() => spaka.invoke("plugins:state", name));
  }, [hasSetup, name, read]);

  if (!pkg?.plugin) return null;
  const plugin = pkg.plugin;
  const shown = state ?? plugin.last;
  const records = shown?.records ?? [];
  const recordsOpen = recordsShown || !!shown?.recordsToCopy;

  const saveSecret = async (secret: string, value: string) => {
    setError(undefined);
    try {
      await spaka.invoke("secrets:set", secret, value);
      setEditing(undefined);
      // A secret given may change where the plugin stands.
      if (hasSetup) read(() => spaka.invoke("plugins:state", name));
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const remove = async () => {
    if (!window.confirm(t.packages.removeConfirm(name))) return;
    try {
      await spaka.invoke("packages:remove", name);
      onBack();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="plugin-page" data-name={name}>
      <header className="flex items-center gap-2">
        <Tip text={p.back}>
          <button
            type="button"
            data-testid="plugin-back"
            aria-label={p.back}
            onClick={onBack}
            className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-muted"
          >
            <ChevronLeft className="size-4" />
          </button>
        </Tip>
        <span className="flex min-w-0 flex-col">
          <h2 className="truncate text-[15px] font-semibold">{name}</h2>
          <span className="truncate text-[11px] text-muted-foreground" data-testid="plugin-about">
            {p.about(plugin.gives, pkg.version, pkg.license)}
          </span>
        </span>
      </header>
      {error && (
        <p className="mx-2.5 text-[12px] text-destructive" data-testid="plugin-error">
          {error}
        </p>
      )}

      {plugin.settings && plugin.settings.length > 0 && (
        <Group title={p.settings} testid="plugin-settings">
          {plugin.settings.map((setting) => (
            <SettingRow
              key={setting.name}
              setting={setting}
              onSave={(value) =>
                void spaka
                  .invoke("plugins:set-setting", name, setting.name, value)
                  .then((list) => {
                    setPkg(list.find((l) => l.name === name));
                    if (hasSetup) read(() => spaka.invoke("plugins:state", name));
                  })
                  .catch((e) => setError(messageOf(e)))
              }
            />
          ))}
        </Group>
      )}

      {plugin.secrets.length > 0 && (
        <Group title={p.secretsTitle} testid="plugin-secrets">
          {plugin.secrets.map((secret) => (
            <Row
              key={secret.name}
              label={
                <span data-testid="plugin-secret" data-name={secret.name} data-set={secret.set ? "true" : "false"}>
                  <span className="font-mono text-[12.5px]">{secret.name}</span>
                </span>
              }
              detail={
                <span className="flex flex-wrap items-center gap-x-1">
                  {secret.keptBySpaka && (
                    <span className="inline-flex items-center gap-1" data-testid="plugin-secret-kept">
                      <Lock className="size-3" />
                      {p.keptBySpaka} ·
                    </span>
                  )}
                  {[
                    secret.purpose.replace(/\.$/, ""),
                    secret.set && secret.at ? t.secrets.setOn(date(secret.at)) : undefined,
                    secret.optional ? p.optional : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              }
            >
              <span className="contents" data-secret={secret.name}>
                {editing === secret.name ? (
                  <SecretValue
                    name={secret.name}
                    onSave={(value) => void saveSecret(secret.name, value)}
                    onCancel={() => setEditing(undefined)}
                  />
                ) : secret.set ? (
                  <>
                    <span className="rounded-full bg-muted px-2 py-px text-[11px] text-success">{t.secrets.set}</span>
                    <Push
                      testid="plugin-secret-replace"
                      tip={t.secrets.replaceTip(secret.name)}
                      onClick={() => setEditing(secret.name)}
                    >
                      {t.secrets.replace}
                    </Push>
                  </>
                ) : (
                  <>
                    {!secret.optional && (
                      <span className="rounded-full bg-warning-muted px-2 py-px text-[11px] text-warning">
                        {t.secrets.missing}
                      </span>
                    )}
                    <Push
                      testid="plugin-secret-give"
                      tip={p.giveTip(secret.name)}
                      onClick={() => setEditing(secret.name)}
                    >
                      {p.give}
                    </Push>
                  </>
                )}
              </span>
            </Row>
          ))}
        </Group>
      )}

      {hasSetup && (
        <Group
          title={p.state}
          testid="plugin-state"
          caption={
            reading ? (
              p.reading
            ) : shown ? (
              <span className="flex flex-wrap items-center gap-x-2">
                {p.checked(time(shown.at))}
                <Tip text={p.checkAgainTip}>
                  <button
                    type="button"
                    data-testid="plugin-check"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() => read(() => spaka.invoke("plugins:state", name))}
                  >
                    {p.checkAgain}
                  </button>
                </Tip>
                {records.length > 0 && !shown.recordsToCopy && (
                  <Tip text={p.showRecordsTip}>
                    <button
                      type="button"
                      data-testid="plugin-records-toggle"
                      className="underline underline-offset-2 hover:text-foreground"
                      onClick={() => setRecordsShown((v) => !v)}
                    >
                      {recordsShown ? p.hideRecords : p.showRecords}
                    </button>
                  </Tip>
                )}
              </span>
            ) : undefined
          }
        >
          {!shown ? (
            <p className="px-3 py-2.5 text-[13px] text-muted-foreground">{p.reading}</p>
          ) : (
            shown.rows.map((row, i) => (
              <Row
                // biome-ignore lint/suspicious/noArrayIndexKey: the rows are the plugin's, in its order
                key={i}
                label={<span data-testid="plugin-state-row">{row.label}</span>}
                detail={row.detail}
              >
                {row.state && <Pill kind={row.state}>{p.states[row.state]}</Pill>}
                {row.action && (
                  <Push
                    testid="plugin-action"
                    tip={row.action.label}
                    disabled={reading}
                    onClick={() => read(() => spaka.invoke("plugins:act", name, row.action!.id))}
                  >
                    {row.action.label}
                  </Push>
                )}
              </Row>
            ))
          )}
          {records.length > 0 && recordsOpen && <Records records={records} toCopy={!!shown?.recordsToCopy} />}
        </Group>
      )}

      <div className="flex justify-end">
        <Push testid="plugin-remove" tip={p.removeTip(name)} onClick={() => void remove()}>
          {p.remove}
        </Push>
      </div>
    </div>
  );
}

/** A setting's field: its value, or its default as a placeholder; saved with Enter or Save. */
function SettingRow({
  setting,
  onSave,
}: {
  setting: NonNullable<NonNullable<PackageInfo["plugin"]>["settings"]>[number];
  onSave: (value: string) => void;
}) {
  const p = t.packages.plugins;
  const [value, setValue] = useState(setting.set ? (setting.value ?? "") : "");
  useEffect(() => setValue(setting.set ? (setting.value ?? "") : ""), [setting.set, setting.value]);
  const changed = value.trim() !== (setting.set ? (setting.value ?? "") : "");
  return (
    <Row
      label={
        <span data-testid="plugin-setting" data-name={setting.name}>
          {setting.label}
        </span>
      }
      detail={p.settingDetail(setting.purpose, setting.name)}
    >
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) onSave(value);
        }}
      >
        <input
          data-testid="plugin-setting-field"
          aria-label={setting.label}
          placeholder={setting.default ?? p.settingNoDefault}
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-52 rounded-md border border-input bg-card px-2 py-1 text-[12.5px] outline-none focus:border-ring"
        />
        {changed && (
          <Push type="submit" primary testid="plugin-setting-save" tip={p.settingSaveTip}>
            {p.settingSave}
          </Push>
        )}
      </form>
    </Row>
  );
}

/** The DNS records a plugin needs, each value copied with a click. */
function Records({ records, toCopy }: { records: PluginSetupState["records"] & {}; toCopy: boolean }) {
  const p = t.packages.plugins;
  const [copied, setCopied] = useState<string>();
  const copy = (key: string, text: string) =>
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? undefined : c)), 1500);
    });
  return (
    <div className="px-3 py-2.5" data-testid="plugin-records">
      {toCopy && <p className="mb-2 text-[11px] text-muted-foreground">{p.recordsToCopy}</p>}
      <div className="grid grid-cols-[52px_minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3 gap-y-1.5 text-[11.5px]">
        <span className="text-muted-foreground">{p.recordType}</span>
        <span className="text-muted-foreground">{p.recordName}</span>
        <span className="text-muted-foreground">{p.recordValue}</span>
        {records.map((record, i) => {
          const key = `${i}`;
          const value = record.priority !== undefined ? `${record.priority} ${record.content}` : record.content;
          return (
            <div key={key} className="contents" data-testid="plugin-record">
              <span className="font-mono">{record.type}</span>
              {/* A long name or value cut short: whole in its tooltip. */}
              <Tip text={record.name}>
                <span className="truncate font-mono">{record.name}</span>
              </Tip>
              <span className="flex min-w-0 items-center gap-1">
                <Tip text={value}>
                  <span className="min-w-0 truncate font-mono">{value}</span>
                </Tip>
                <Tip text={copied === key ? p.copied : p.copyTip(record.name)}>
                  <button
                    type="button"
                    aria-label={p.copyTip(record.name)}
                    onClick={() => copy(key, record.content)}
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="size-3" />
                  </button>
                </Tip>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
