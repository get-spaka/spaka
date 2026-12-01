// Putting the website online elsewhere than at Spaka (Q187, Q552-Q555), one
// screen for each hosting service of the Publish dialog's row (Q571; Q583,
// version A): titled by the service, with every step shown from the start,
// numbered, each with its button, the one under way marked and those done
// ticked. Spaka does what it can: it proposes a folder without asking (it can
// be changed), opens the service's page, and gives the folder to drag from
// the dialog onto that page. Once the maker has followed a service's steps,
// it opens on the steps of an update, from the same folder. A service that
// cannot take the website says so, and why, rather than show steps; one that
// would lose what visitors send asks for the forms' services first. The
// technical ones (Cloudflare, a server) say what they need before anything.
import { ArrowLeft, Check, Copy, FolderOpen, TriangleAlert, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type {
  ElsewhereHost,
  ExportLink,
  ExportResult,
  ProjectInfo,
  PublishChoice,
  PublishInfo,
} from "../../shared/ipc";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { HOST_LOGOS } from "../lib/host-logos";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import { Tip } from "./ui/tip";

const e = t.export.elsewhere;
const s = t.export.spaka;

/** The row of hosting services, in its order (Q571). */
export const HOSTS: { id: ElsewhereHost; logo?: string }[] = [
  { id: "netlify", logo: HOST_LOGOS.netlify },
  { id: "cloudflare", logo: HOST_LOGOS.cloudflare },
  { id: "github", logo: HOST_LOGOS.github },
  { id: "server", logo: HOST_LOGOS.docker },
  { id: "folder" },
];

/** The hosting services that take pages alone: what visitors send is not kept there (Q553). */
const STATIC_HOSTS = new Set<ElsewhereHost>(["netlify", "github"]);
/** Those that need a terminal. */
const TECHNICAL = new Set<ElsewhereHost>(["cloudflare", "server"]);

/** The builder of a hosting service: a folder takes the server's export when a page keeps what visitors send. */
export function builderOf(host: ElsewhereHost, choices: PublishChoice[]): string {
  if (host === "cloudflare") return "cloudflare";
  if (host === "server") return "node";
  if (host === "folder") return choices.find((c) => c.id === "static")?.refused?.length ? "node" : "static";
  return "static";
}

/** The steps after the save, the first time and for an update. */
const FIRST: Record<ElsewhereHost, string[]> = {
  netlify: ["open", "drop", "keep"],
  github: ["repo", "upload", "pages"],
  cloudflare: ["install", "login", "deploy", "migrate"],
  server: ["docker", "server"],
  folder: [],
};
const UPDATE: Record<ElsewhereHost, string[]> = {
  netlify: ["open-deploys", "drop-deploys"],
  github: ["open-repo", "upload-again"],
  cloudflare: ["deploy", "migrate"],
  server: ["docker"],
  folder: [],
};
/** The page a step's button opens. */
const OPENS: Record<string, ExportLink> = {
  open: "netlify",
  "open-deploys": "netlify-app",
  repo: "github-new",
  "open-repo": "github-home",
};
/** The steps the folder is dragged in, from the dialog. */
const DRAGS = new Set(["drop", "drop-deploys"]);
/** Those that upload what the folder holds, which GitHub takes from the Finder (a folder dragged would add its name to the addresses). */
const SHOWS = new Set(["upload", "upload-again"]);
/** Each service's steps for a domain name of one's own, by builder, and its help. */
const DOMAIN: Record<ElsewhereHost, { steps?: string; help?: ExportLink; helpText?: string }> = {
  netlify: { steps: "static", help: "netlify-domain", helpText: t.export.domain.help.static },
  github: { help: "github-domain", helpText: t.export.domain.otherHelp.github },
  cloudflare: { steps: "cloudflare", help: "worker-domain", helpText: t.export.domain.help.cloudflare },
  server: { steps: "node" },
  folder: {},
};

/** A folder shown by its last three names: Documents › Spaka › Exports › Camille Roux. */
const shownFolder = (path: string) => path.split(/[\\/]/).filter(Boolean).slice(-4).join(" › ");

type StepState = "later" | "now" | "next" | "done";

export function PublishElsewhere({
  project,
  working,
  host,
  onClose,
  onSpaka,
}: {
  project: ProjectInfo;
  working: boolean;
  host: ElsewhereHost;
  onClose: () => void;
  /** Back to publishing at spaka.app. */
  onSpaka: () => void;
}) {
  const [info, setInfo] = useState<PublishInfo | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [update, setUpdate] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [reached, setReached] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState(false);

  useEffect(() => {
    setResult(null);
    setReached(-1);
    setError(null);
    void spaka
      .invoke("export:choices")
      .then(setInfo)
      .catch((error) => setError(messageOf(error)));
    void spaka.invoke("export:host-folder", host).then(async (known) => {
      setUpdate(!!known);
      setFolder(known ?? (await spaka.invoke("export:default-folder")));
    });
  }, [host]);

  const builder = info ? builderOf(host, info.choices) : undefined;
  const choice = info?.choices.find((c) => c.id === builder);
  const refused = STATIC_HOSTS.has(host) ? (choice?.refused ?? []) : [];
  const forms = choice?.needs.formServices && (info?.forms.length ?? 0) > 0 ? info!.forms : [];
  const name = e.names[host] ?? host;
  const technical = TECHNICAL.has(host);
  const steps = (update ? UPDATE : FIRST)[host];
  const commands = new Map(result?.guide.map((step) => [step.id, step.command]) ?? []);

  const save = async (target: string) => {
    if (!builder) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await spaka.invoke("export:run", target, builder, host);
      setResult(saved);
      setFolder(saved.folder);
      setReached(-1);
    } catch (error) {
      setError(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  const change = async () => {
    const picked = await spaka.invoke("export:choose-folder");
    if (!picked) return;
    setFolder(picked);
    setResult(null);
    setUpdate(false);
  };
  // A step done marks those before it done too: those that are only read are done once a later one is.
  const reach = (index: number) => setReached((was) => Math.max(was, index));
  const stateOf = (index: number): StepState => {
    if (!result) return "later";
    if (index <= reached) return "done";
    return index === reached + 1 ? "now" : "next";
  };

  const header = (
    <div className="flex items-start gap-3">
      <HostLogo host={host} />
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {host === "folder" ? e.folderTitle : update ? e.updateTitle(name) : e.title(name)}
          {technical && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {e.technical}
            </span>
          )}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground" data-testid="elsewhere-line">
          {update && project.siteUrl ? (
            <>
              <span className="font-medium text-success">●</span> {e.onlineAt(hostOf(project.siteUrl))}
            </>
          ) : (
            e.lines[host]
          )}
        </p>
      </div>
      <Button variant="ghost" size="icon-sm" onClick={onClose} tip={t.export.closeTip} data-testid="export-close">
        <X />
      </Button>
    </div>
  );

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
      <Button variant="ghost" size="sm" tip={e.backTip} data-testid="publish-back" onClick={onSpaka}>
        <ArrowLeft />
        {technical ? e.backTechnical : e.back}
      </Button>
      {(DOMAIN[host].steps || DOMAIN[host].help) && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={domain}
          tip={e.domainTip}
          data-testid="publish-domain-toggle"
          onClick={() => setDomain(!domain)}
        >
          {e.domain}
        </Button>
      )}
    </div>
  );

  if (refused.length > 0)
    return (
      <section className="flex flex-col gap-5" data-testid="publish-host-steps" data-host={host} data-refused>
        {header}
        <div
          className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning-muted p-4 text-sm"
          data-testid="publish-refused"
        >
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlert className="size-4 text-warning" />
            {e.refused.title(name)}
          </p>
          <p className="text-muted-foreground">{e.refused.body(name, refused.join(", "))}</p>
          <Button className="self-start" tip={e.backTip} data-testid="publish-refused-spaka" onClick={onSpaka}>
            {e.refused.spaka}
          </Button>
          <p className="text-xs text-muted-foreground">{e.refused.others}</p>
        </div>
        {footer}
      </section>
    );

  return (
    <section
      className="flex flex-col gap-5"
      data-testid="publish-host-steps"
      data-host={host}
      data-mode={update ? "update" : "first"}
    >
      {header}

      {forms.length > 0 && (
        <div
          className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-muted p-3"
          data-testid="form-services"
        >
          <p className="flex items-center gap-2 text-sm font-medium">
            <TriangleAlert className="size-4 text-warning" />
            {e.forms.title(name)}
          </p>
          <p className="text-xs text-muted-foreground">{e.forms.body}</p>
          {forms.map((form) => (
            <FormService key={form} name={form} initial={project.formServices?.[form] ?? ""} />
          ))}
          <TextButton tip={e.backTip} testid="form-services-spaka" onClick={onSpaka}>
            <span className="text-xs">{e.forms.spaka}</span>
          </TextButton>
        </div>
      )}

      {technical && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium">{e.need}</p>
          <div className="flex flex-wrap gap-1.5">
            {e.needs[host]?.map((need) => (
              <span key={need} className="rounded-md border px-2 py-0.5 text-xs">
                {need}
              </span>
            ))}
          </div>
        </div>
      )}

      <ol className="flex flex-col" data-testid="publish-guide" data-builder={builder}>
        <Step
          id="save"
          n={1}
          state={result ? "done" : "now"}
          last={steps.length === 0}
          title={result ? e.save.saved(result.pages.length) : update ? e.save.update : e.save.title}
        >
          {result ? (
            <p
              className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground"
              data-testid="export-result"
            >
              <span className="truncate">{shownFolder(result.folder)}</span>·
              <TextButton tip={t.export.reveal} onClick={() => void spaka.invoke("export:reveal", result.folder)}>
                {e.save.show}
              </TextButton>
              ·
              <TextButton tip={e.save.againTip} testid="export-again" onClick={() => void save(result.folder)}>
                {e.save.again}
              </TextButton>
            </p>
          ) : (
            <>
              {folder && (
                <p className="text-xs text-muted-foreground" data-testid="export-folder">
                  {e.save.in(shownFolder(folder))}{" "}
                  <TextButton tip={e.save.changeTip} testid="export-choose" onClick={() => void change()}>
                    {e.save.change}
                  </TextButton>
                </p>
              )}
              <Button
                className="self-start"
                disabled={!folder || !builder || busy || working}
                tip={update ? e.save.againTip : e.save.buttonTip}
                data-testid="export-save"
                onClick={() => folder && void save(folder)}
              >
                <FolderOpen />
                {busy ? e.save.saving : update ? e.save.again : e.save.button}
              </Button>
              {working && <p className="text-xs text-muted-foreground">{t.export.agentWorking}</p>}
            </>
          )}
          {error && (
            <p className="text-sm text-destructive" data-testid="export-error">
              {error}
            </p>
          )}
          {result && result.warnings.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-muted-foreground" data-testid="export-warnings">
              {result.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </Step>
        {steps.map((id, index) => {
          const words = e.steps[host]?.[id];
          const state = stateOf(index);
          const command = commands.get(id);
          const opens = OPENS[id];
          return (
            <Step
              key={id}
              id={id}
              n={index + 2}
              state={state}
              last={index === steps.length - 1}
              title={words?.title ?? id}
            >
              {words?.detail && state !== "later" && <p className="text-xs text-muted-foreground">{words.detail}</p>}
              {result && opens && (
                <Button
                  variant={state === "now" ? "default" : "outline"}
                  size="sm"
                  className="self-start"
                  tip={t.export.hostTip}
                  data-testid="open-host"
                  onClick={() => {
                    reach(index);
                    void spaka.invoke("export:open-host", opens);
                  }}
                >
                  {words?.button}
                </Button>
              )}
              {result && DRAGS.has(id) && (
                <div className="flex flex-wrap items-center gap-2">
                  <FolderTile folder={result.folder} onDrag={() => reach(index)} />
                  <Button
                    variant="ghost"
                    size="sm"
                    tip={t.export.reveal}
                    data-testid="show-folder"
                    onClick={() => void spaka.invoke("export:reveal", result.folder)}
                  >
                    {e.showFolder}
                  </Button>
                </div>
              )}
              {result && SHOWS.has(id) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start"
                  tip={t.export.reveal}
                  data-testid="show-folder"
                  onClick={() => {
                    reach(index);
                    void spaka.invoke("export:reveal", result.folder);
                  }}
                >
                  <FolderOpen />
                  {e.showFolder}
                </Button>
              )}
              {command && <Command command={command} onCopy={() => reach(index)} />}
            </Step>
          );
        })}
      </ol>

      {result && host === "folder" && (
        <p className="text-sm text-muted-foreground">{result.builder === "static" ? e.anyHost : e.readme}</p>
      )}
      {result && technical && <p className="text-xs text-muted-foreground">{e.readme}</p>}

      {update && !technical && host !== "folder" && (
        <div className="flex flex-col gap-2 rounded-lg border p-3" data-testid="publish-move">
          <p className="text-sm text-muted-foreground">{e.move}</p>
          <Button variant="outline" tip={e.moveTip} data-testid="publish-move-spaka" onClick={onSpaka}>
            {e.moveButton}
          </Button>
        </div>
      )}
      {update && (
        <TextButton tip={e.firstStepsTip} testid="publish-first-steps" onClick={() => setUpdate(false)}>
          {e.firstSteps}
        </TextButton>
      )}

      {domain && <DomainHelp host={host} />}
      {footer}
    </section>
  );
}

/** The hosting service's logo, in a small tile. */
function HostLogo({ host }: { host: ElsewhereHost }) {
  const logo = HOSTS.find((h) => h.id === host)?.logo;
  return (
    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card">
      {logo ? (
        <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
          <path d={logo} />
        </svg>
      ) : (
        <FolderOpen className="size-4" />
      )}
    </span>
  );
}

/** One step of the list: its number (or a tick), its title, and what it needs. */
function Step({
  id,
  n,
  state,
  last,
  title,
  children,
}: {
  id: string;
  n: number;
  state: StepState;
  last: boolean;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li
      data-testid="guide-step"
      data-id={id}
      data-state={state}
      className="relative grid grid-cols-[1.25rem_1fr] gap-x-3"
    >
      {!last && <span className="absolute top-6 bottom-1 left-2.5 w-px bg-border" aria-hidden="true" />}
      <span
        className={cn(
          "relative flex size-5 items-center justify-center rounded-full border bg-background text-[11px] font-semibold text-muted-foreground",
          state === "now" && "border-primary bg-primary text-primary-foreground",
          state === "done" && "border-success bg-success text-primary-foreground",
        )}
      >
        {state === "done" ? <Check className="size-3" strokeWidth={3} /> : n}
      </span>
      <div className={cn("flex min-w-0 flex-col gap-2 pb-5", last && "pb-0")}>
        <p
          className={cn(
            "text-sm",
            state === "now" && "font-medium",
            (state === "later" || state === "done") && "text-muted-foreground",
          )}
        >
          {title}
        </p>
        {children}
      </div>
    </li>
  );
}

/** The export's folder, dragged from the dialog onto the hosting service's page (Q583). */
function FolderTile({ folder, onDrag }: { folder: string; onDrag: () => void }) {
  const name = folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder;
  return (
    <Tip text={e.dragTip}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dragged with the pointer; "Show the folder" does the same from the keyboard */}
      <div
        draggable
        data-testid="export-drag"
        className="flex cursor-grab items-center gap-2.5 rounded-lg border border-dashed border-primary/60 bg-primary/5 px-3 py-2 active:cursor-grabbing"
        onDragStart={(event) => {
          event.preventDefault();
          onDrag();
          spaka.send("export:drag", folder);
        }}
      >
        <FolderOpen className="size-5 text-primary" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block text-xs text-muted-foreground">{e.drag}</span>
        </span>
      </div>
    </Tip>
  );
}

/** A command to run in a terminal, with a button that copies it. */
function Command({ command, onCopy }: { command: string; onCopy: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1" data-testid="guide-command">
      <code className="min-w-0 flex-1 break-all font-mono text-xs">{command}</code>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 shrink-0"
        tip={e.copyTip}
        onClick={() =>
          void navigator.clipboard.writeText(command).then(() => {
            onCopy();
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
        }
      >
        {copied ? <Check /> : <Copy />}
        {copied ? e.copied : e.copy}
      </Button>
    </div>
  );
}

/** A link-like button, inside a line of text. */
function TextButton({
  tip,
  testid,
  onClick,
  children,
}: {
  tip: string;
  testid?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tip text={tip}>
      <button
        type="button"
        data-testid={testid}
        className="self-start font-medium text-primary underline-offset-2 hover:underline"
        onClick={onClick}
      >
        {children}
      </button>
    </Tip>
  );
}

/** How to give the website a domain name of one's own, at this hosting service. */
function DomainHelp({ host }: { host: ElsewhereHost }) {
  const { steps, help, helpText } = DOMAIN[host];
  const list = steps ? t.export.domain.steps[steps] : undefined;
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm" data-testid="publish-domain" data-host={host}>
      <p className="font-medium">{e.domain}</p>
      <p className="text-muted-foreground">{t.export.domain.intro}</p>
      {list && (
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          {list.map((step) => (
            <li key={step} data-testid="domain-step">
              {step}
            </li>
          ))}
        </ol>
      )}
      {help && helpText && (
        <TextButton tip={t.export.hostTip} onClick={() => void spaka.invoke("export:open-host", help)}>
          {helpText}
        </TextButton>
      )}
    </div>
  );
}

/** A form's form service address (Q178), kept in the project. */
function FormService({ name, initial }: { name: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-1"
      data-testid="form-service"
      data-name={name}
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        spaka
          .invoke("projects:set-form-service", name, value)
          .then(() => {
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
          })
          .catch((error) => setError(messageOf(error)));
      }}
    >
      <span className="text-xs font-medium">{t.export.forms.label(name)}</span>
      <div className="flex gap-2">
        <input
          type="url"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="https://"
          aria-label={t.export.forms.label(name)}
          className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="h-8"
          tip={t.export.forms.saveTip}
          data-testid="form-service-save"
        >
          {saved ? t.export.forms.saved : t.export.forms.save}
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </form>
  );
}

/** A website's address shown by its host name alone. */
function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** The row of the other hosting services, with their logos (Q571): each opens its own steps (Q583). */
export function HostRow({ refused, onPick }: { refused: string[]; onPick: (host: ElsewhereHost) => void }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {s.elsewhere}
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex flex-wrap gap-1.5" data-testid="publish-hosts">
        {HOSTS.map((host) => {
          const marked = STATIC_HOSTS.has(host.id) && refused.length > 0;
          return (
            <Tip key={host.id} text={s.elsewhereTip(s.hosts[host.id])}>
              <button
                type="button"
                data-testid={host.id === "folder" ? "publish-elsewhere" : "publish-host"}
                data-id={host.id}
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:bg-accent"
                onClick={() => onPick(host.id)}
              >
                {host.logo ? (
                  <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
                    <path d={host.logo} />
                  </svg>
                ) : (
                  <FolderOpen className="size-3.5" />
                )}
                {s.hosts[host.id]}
                {marked && <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />}
              </button>
            </Tip>
          );
        })}
      </div>
      {refused.length > 0 && <p className="text-xs text-muted-foreground">{s.pagesOnly(refused.join(", "))}</p>}
    </section>
  );
}
