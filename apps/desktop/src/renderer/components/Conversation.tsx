import { ArrowUp, Check, ChevronRight, CircleSlash, Eraser, Loader2, SlidersHorizontal, Square, X } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type Activity,
  type AgentPart,
  type ConversationItem,
  type Grounded,
  isPlan,
  isQuiet,
  isWaiting,
  isWorking,
  waitingFor,
} from "../../shared/conversation";
import { effortFor, effortsOf } from "../../shared/efforts";
import {
  type AgentMode,
  type AgentStatus,
  accountOf,
  accountReady,
  type Effort,
  type OutputStyle,
  type PreviewState,
  type ProjectInfo,
  usableModel,
} from "../../shared/ipc";
import { useCommands } from "../hooks/useCommand";
import { useAppSettings, useSandbox } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { signInErrorSettled } from "../lib/sign-in-error";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { ModelOptions } from "../settings/model";
import { AccountBar, accountBarShown } from "./AccountBar";
import { AdaptationBar, useAdaptation } from "./AdaptationBar";
import { AgentText } from "./AgentText";
import { BlocksTab } from "./BlocksTab";
import { ContentTab } from "./ContentTab";
import { PagesCard } from "./PagesCard";
import { PlanCard } from "./PlanCard";
import { QuestionCard } from "./QuestionCard";
import { SandboxBar } from "./SandboxPanel";
import { SecretCard } from "./SecretCard";
import { ThemeTab } from "./ThemeTab";
import { ExpandSidebarButton } from "./UpdateNote";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/native-select";
import { Tip } from "./ui/tip";

/** The middle column's tabs, in their order. */
const TABS = ["conversation", "blocks", "theme", "content"] as const;
type Tab = (typeof TABS)[number];

export function Conversation({
  project,
  items,
  status,
  sidebarOpen,
  onExpandSidebar,
  othersWaiting,
  onSiteSettings,
  preview,
  hidden = false,
}: {
  project: ProjectInfo | null;
  items: ConversationItem[];
  status: AgentStatus;
  sidebarOpen: boolean;
  onExpandSidebar: () => void;
  /** Another website waits for the maker's answer: a dot on the button that shows the sidebar. */
  othersWaiting?: boolean;
  /** Opens the website's own settings (Q118), reached here when the sidebar is hidden too (Q409). */
  onSiteSettings: () => void;
  preview: PreviewState;
  /** The page is shown at full width: hidden, not unmounted, so its draft and tab stay. */
  hidden?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const sandbox = useSandbox();
  // The middle column's tabs (Q100): the conversation, the gallery's blocks.
  const [tab, setTab] = useState<Tab>("conversation");
  const shownTab = project ? tab : "conversation";
  // ⌘1 to ⌘4 (Q335), once a website is open.
  const tabCommand = (name: Tab) => () => project && setTab(name);
  useCommands({
    "tab-conversation": tabCommand("conversation"),
    "tab-blocks": tabCommand("blocks"),
    "tab-theme": tabCommand("theme"),
    "tab-content": tabCommand("content"),
  });
  // Before the first message there is no project yet: the choice waits for it.
  const [newSettings, setNewSettings] = useNewSettings(status);
  // Read here, not in the messages: a settled error would show an instant each time they come back.
  const { claudeSignedInAt } = useAppSettings();
  const working = isWorking(items);
  // The agent waits for the maker's answer: editing comes back, and the message box answers (Q284, Q294).
  const waiting = isWaiting(items);
  const planWaits = isPlan(waitingFor(items));
  // A website being adapted from its template, page by page (Q303).
  const adaptation = useAdaptation(project?.id);
  const editingPaused = working && !waiting;
  const model = project?.model ?? newSettings.model;
  const input = useRef<HTMLTextAreaElement>(null);
  // "Ask the agent about it" (Q136): the page's address starts the message, the field takes the keyboard.
  const [prefilled, setPrefilled] = useState(0);
  useEffect(
    () =>
      spaka.on("conversation:prefill", (text) => {
        setTab("conversation");
        setDraft((d) => (d.trim() ? `${d.trimEnd()}\n${text}` : text));
        setPrefilled((n) => n + 1);
      }),
    [],
  );
  useEffect(() => {
    const el = input.current;
    if (!prefilled || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [prefilled]);

  const send = () => {
    const text = draft.trim();
    if (!text || editingPaused) return;
    setDraft("");
    void spaka.invoke("conversation:send", text, project ? undefined : newSettings).catch(() => setDraft(text));
  };
  return (
    <section
      data-testid="conversation"
      className={cn("relative flex w-[420px] shrink-0 flex-col border-r bg-background", hidden && "hidden")}
    >
      {/* Room for the window's buttons when the sidebar is hidden. */}
      <div
        className={cn(
          "drag-region flex h-13 shrink-0 items-center gap-2",
          sidebarOpen ? "px-4" : "pr-4 pl-20 overlay:pl-controls-4",
        )}
      >
        {!sidebarOpen && <ExpandSidebarButton onClick={onExpandSidebar} waiting={othersWaiting} />}
        {project && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="no-drag -mr-1 text-muted-foreground"
            onClick={onSiteSettings}
            tip={t.site.open(project.name)}
            data-testid="header-site-settings"
          >
            <SlidersHorizontal />
          </Button>
        )}
        {project && (
          <span data-testid="project-name" className="truncate text-sm font-medium">
            {project.name}
          </span>
        )}
        <div className="ml-auto" />
        {project && items.length > 0 && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="no-drag text-muted-foreground"
            disabled={working}
            onClick={() => void spaka.invoke("conversation:start-over")}
            tip={t.conversation.startOverTip}
            data-testid="start-over"
          >
            <Eraser />
          </Button>
        )}
      </div>

      {project && (
        <div role="tablist" className="flex shrink-0 gap-1 border-b px-3">
          {TABS.map((name) => (
            <Tip key={name} text={t.tabs.tips[name]} command={`tab-${name}`}>
              <button
                type="button"
                role="tab"
                aria-selected={shownTab === name}
                data-testid={`tab-${name}`}
                data-tour={name === "conversation" ? undefined : name}
                onClick={() => setTab(name)}
                className={cn(
                  "-mb-px border-b-2 px-2 py-1.5 text-xs font-medium",
                  shownTab === name
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.tabs[name]}
              </button>
            </Tip>
          ))}
        </div>
      )}

      {shownTab === "blocks" ? (
        <BlocksTab
          projectId={project?.id}
          theme={preview.theme}
          hasPage={preview.route !== null && preview.routes.length > 0}
          working={editingPaused}
        />
      ) : shownTab === "content" ? (
        <ContentTab
          working={editingPaused}
          onAsk={(text) => {
            setTab("conversation");
            setDraft((d) => (d.trim() ? `${d.trimEnd()}\n${text}` : text));
            setPrefilled((n) => n + 1);
          }}
        />
      ) : shownTab === "theme" ? (
        <ThemeTab
          project={project?.id}
          theme={preview.theme}
          working={editingPaused}
          onAskAgent={(message) => {
            setTab("conversation");
            void spaka.invoke("conversation:send", message);
          }}
        />
      ) : (
        <>
          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 text-center">
              <h1 className="text-lg font-semibold tracking-tight">{t.conversation.emptyTitle}</h1>
              <p className="max-w-72 text-sm text-muted-foreground">{t.conversation.emptyText}</p>
            </div>
          ) : (
            <Messages items={items} claudeSignedInAt={claudeSignedInAt} />
          )}

          {adaptation && (adaptation.chosen || !working) && <AdaptationBar state={adaptation} working={working} />}

          <MessageBox
            project={project}
            status={status}
            above={
              // No sandbox, no agent (Q816): before any account's trouble (Q819).
              sandbox.failed ? (
                <SandboxBar failed={sandbox.failed} checking={sandbox.checking} />
              ) : (
                accountBarShown(status, model) && (
                  <AccountBar status={status} model={model} modelName={modelName(status, model)} />
                )
              )
            }
            draft={draft}
            onDraft={setDraft}
            onSend={send}
            input={input}
            working={working}
            waiting={waiting}
            placeholder={
              planWaits
                ? t.conversation.changesPlaceholder
                : waiting
                  ? t.conversation.answerPlaceholder
                  : items.length
                    ? t.conversation.placeholderFollowUp
                    : t.conversation.placeholder
            }
            newSettings={newSettings}
            onNewSettings={setNewSettings}
          />
        </>
      )}
    </section>
  );
}

/**
 * The model and effort for a new website: chosen before its first message, or
 * the settings' (Q117), on an account that is connected (Q275).
 */
export function useNewSettings(status: AgentStatus) {
  const defaults = useAppSettings();
  const [chosen, setChosen] = useState<NewSettings>();
  const asked = chosen ?? { model: defaults.newModel, effort: defaults.newEffort, mode: "build" as const };
  return [{ ...asked, model: usableModel(status, asked.model) }, setChosen] as const;
}

/** The model, effort and Build / Plan mode of a website not created yet (Q117, Q286). */
export type NewSettings = { model: string; effort: Effort; mode: AgentMode };

/** A model as the maker knows it, or its account's name when its account is not connected. */
export function modelName(status: AgentStatus, model: string): string {
  return status.models.find((m) => m.id === model)?.name ?? t.accounts.names[accountOf(model)];
}

/**
 * The message field, the model and effort, and the send or stop button: under
 * the conversation, and at the bottom of the start screen (Q245).
 */
export function MessageBox({
  project,
  status,
  draft,
  onDraft,
  onSend,
  input,
  working,
  waiting = false,
  placeholder,
  newSettings,
  onNewSettings,
  className,
  above,
  children,
  noPlan = false,
  active = false,
  fieldClassName,
  sendBlocked,
}: {
  project: ProjectInfo | null;
  status: AgentStatus;
  draft: string;
  onDraft: (draft: string) => void;
  onSend: () => void;
  input?: RefObject<HTMLTextAreaElement | null>;
  working: boolean;
  /** The agent waits for the maker's answer: what is typed answers it (Q284). */
  waiting?: boolean;
  placeholder: string;
  newSettings: NewSettings;
  onNewSettings: (settings: NewSettings) => void;
  className?: string;
  /** Joined to the box's top: the bar of an account with trouble (Q775). */
  above?: ReactNode;
  /** Shown above the field, inside its frame: the template chosen (Q249). */
  children?: ReactNode;
  /** A website started from a template has no plan mode: the card of pages and the adaptation stand for it (Q312). */
  noPlan?: boolean;
  /** The zone the maker is in, on the start screen: its border thicker. */
  active?: boolean;
  /** The field's own height, on the start screen: taller when starting from scratch. */
  fieldClassName?: string;
  /** Why the message cannot be sent yet, its button's tip: no template chosen on the start screen. */
  sendBlocked?: string;
}) {
  // Sending waits for a working account, and for Spaka's sandbox (Q816).
  const sandboxFailed = !!useSandbox().failed;
  const blocked = sandboxFailed || !accountReady(status, project?.model ?? newSettings.model);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      // Enter waits for the sandbox as the button does; the main process refuses it too.
      if (!sandboxFailed) onSend();
    }
  };
  return (
    <form
      className={cn("p-3", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (!sandboxFailed) onSend();
      }}
    >
      {above}
      <div
        data-tour="conversation"
        data-active={active || undefined}
        className={cn(
          "rounded-xl border bg-background p-2 shadow-xs focus-within:ring-[3px] focus-within:ring-ring/30",
          active && "border-2 border-primary p-[7px]",
          above && "rounded-t-none",
        )}
      >
        {children}
        <textarea
          data-testid="message-input"
          ref={input}
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          rows={3}
          className={cn(
            "max-h-48 w-full resize-none bg-transparent px-1 py-1 text-sm outline-none placeholder:text-muted-foreground",
            fieldClassName,
          )}
        />
        <div className="flex min-w-0 items-center gap-1">
          <ModelControls
            project={project}
            status={status}
            newSettings={newSettings}
            onNewSettings={onNewSettings}
            working={working}
            noPlan={noPlan}
          />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {working && (
              <Button
                type="button"
                size="icon-sm"
                variant="secondary"
                data-testid="stop"
                onClick={() => void spaka.invoke("conversation:stop")}
                tip={t.conversation.stopTip}
              >
                <Square className="size-3 fill-current" />
              </Button>
            )}
            {(!working || waiting) && (
              <Button
                type="submit"
                size="icon-sm"
                data-testid="send"
                disabled={!draft.trim() || blocked || !!sendBlocked}
                tip={sendBlocked ?? t.conversation.sendTip}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

function Messages({ items, claudeSignedInAt }: { items: ConversationItem[]; claudeSignedInAt: number }) {
  const style = useAppSettings().outputStyle;
  const working = isWorking(items);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  // Follows the agent as it writes, unless the maker scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  });
  return (
    <div
      ref={scroller}
      data-testid="messages"
      onScroll={(event) => {
        const el = event.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
      className="flex-1 select-text space-y-4 overflow-y-auto px-4 py-3"
    >
      {items.map((item) => {
        if (item.kind === "maker")
          return (
            <div key={item.id} data-testid="maker-message" className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-secondary px-3 py-2 text-sm">
                {item.text}
              </div>
            </div>
          );
        if (item.kind === "notice")
          return (
            <div key={item.id} data-testid="notice" className="text-center text-xs text-muted-foreground">
              <p>{item.text}</p>
              {/* A button that asks the agent, as the maker's message (Q538). */}
              {item.action && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-1.5"
                  disabled={working}
                  onClick={() => void spaka.invoke("conversation:send", item.action!.message)}
                  tip={item.action.tip}
                  data-testid="notice-action"
                >
                  {item.action.label}
                </Button>
              )}
            </div>
          );
        // Claude signed in to since: the error is no longer true. What the agent had begun reads as stopped.
        const settled = signInErrorSettled(item, claudeSignedInAt);
        if (settled && !item.parts.length) return null;
        return (
          <div key={item.id} data-testid="agent-message" data-status={item.status} className="space-y-1.5 text-sm">
            <AgentParts parts={item.parts} working={item.status === "working"} style={style} />
            {item.status === "working" && <Thinking parts={item.parts} />}
            {(item.status === "stopped" || settled) && (
              <p className="text-xs text-muted-foreground">{t.conversation.stopped}</p>
            )}
            {item.status === "failed" && item.error && !settled && (
              <p data-testid="agent-error" className="text-xs text-destructive">
                {item.error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The agent's words and steps, as the output style says (Q127). Discreet: a
 * run of steps is one line, "5 steps", that unfolds, and only the step under
 * way shows while the agent works. Normal: one line per step. Detailed: each
 * step with what it ran or searched and why it failed, and the agent's
 * thinking, in grey.
 */
function AgentParts({ parts, working, style }: { parts: AgentPart[]; working: boolean; style: OutputStyle }) {
  const shown = style === "detailed" ? parts : parts.filter((p) => p.kind !== "thinking");
  if (style !== "discreet")
    return shown.map((part, index) =>
      part.kind === "activity" ? (
        <ActivityLine key={part.activity.id} activity={part.activity} detailed={style === "detailed"} />
      ) : (
        // biome-ignore lint/suspicious/noArrayIndexKey: parts only grow at the end
        <PartView key={index} part={part} streaming={working && index === shown.length - 1} />
      ),
    );
  // Runs of steps, between the agent's words.
  const groups: ({ kind: "steps"; activities: Activity[] } | Exclude<AgentPart, { kind: "activity" }>)[] = [];
  for (const part of shown) {
    const last = groups.at(-1);
    if (part.kind !== "activity") groups.push(part);
    else if (last?.kind === "steps") last.activities.push(part.activity);
    else groups.push({ kind: "steps", activities: [part.activity] });
  }
  return groups.map((group, index) => {
    if (group.kind !== "steps")
      // biome-ignore lint/suspicious/noArrayIndexKey: parts only grow at the end
      return <PartView key={index} part={group} streaming={working && index === groups.length - 1} />;
    const steps = group.activities;
    if (working && index === groups.length - 1) return <ActivityLine key={steps.at(-1)!.id} activity={steps.at(-1)!} />;
    if (steps.length === 1) return <ActivityLine key={steps[0]!.id} activity={steps[0]!} />;
    return <Steps key={steps[0]!.id} activities={steps} />;
  });
}

/** How long the parts stay still before the agent counts as thinking: words arriving change them sooner. */
const STILL_MS = 1200;
/** From when the seconds show. */
const SECONDS_FROM_MS = 5000;

/**
 * While the agent works and nothing else moves (no step under way, no words
 * arriving), the pill's bars, "Thinking…" and, from 5 seconds on, the seconds
 * of that stretch (Q548). At the turn's start it shows at once.
 */
function Thinking({ parts }: { parts: AgentPart[] }) {
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  // biome-ignore lint/correctness/useExhaustiveDependencies: a change of the parts is what restarts the stretch
  useEffect(() => {
    const at = Date.now();
    setSince(at);
    setNow(at);
  }, [parts]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const still = now - since;
  if (!isQuiet(parts) || (parts.length > 0 && still < STILL_MS)) return null;
  return (
    <p
      data-testid="agent-thinking"
      role="status"
      className="flex items-center gap-2.5 text-[13px] text-muted-foreground"
    >
      <span className="thinking-bars" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="font-medium text-foreground">{t.conversation.thinkingNow}</span>
      {still >= SECONDS_FROM_MS && (
        <span className="tabular-nums">{t.conversation.seconds(Math.floor(still / 1000))}</span>
      )}
    </p>
  );
}

/** The agent's words, its thinking, or a card of its questions or of its plan. */
function PartView({ part, streaming }: { part: Exclude<AgentPart, { kind: "activity" }>; streaming: boolean }) {
  if (part.kind === "question") return <QuestionCard card={part.card} />;
  if (part.kind === "pages") return <PagesCard card={part.card} />;
  if (part.kind === "secret") return <SecretCard card={part.card} />;
  if (part.kind === "plan") return <PlanCard card={part.card} />;
  return <PartText part={part} streaming={streaming} />;
}

function PartText({
  part,
  streaming = false,
}: {
  part: { kind: "text" | "thinking"; text: string };
  streaming?: boolean;
}) {
  if (part.kind === "thinking")
    return (
      <p
        data-testid="thinking"
        className="whitespace-pre-wrap border-l-2 border-border pl-2 text-xs leading-relaxed text-muted-foreground italic"
      >
        {part.text.trim()}
      </p>
    );
  return <AgentText text={part.text.trim()} streaming={streaming} />;
}

function Steps({ activities }: { activities: Activity[] }) {
  const [open, setOpen] = useState(false);
  const failed = activities.filter((a) => a.state === "failed" || a.state === "refused").length;
  return (
    <div>
      <Tip text={open ? t.conversation.hideSteps : t.conversation.showSteps}>
        <button
          type="button"
          data-testid="steps"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
          {t.conversation.steps(activities.length, failed)}
        </button>
      </Tip>
      {open ? (
        <div className="mt-1 space-y-1.5 pl-5.5">
          {activities.map((a) => (
            <ActivityLine key={a.id} activity={a} />
          ))}
        </div>
      ) : (
        // Folded, the steps still show what Google Search found, which its terms ask for (Q424, Q437).
        activities.flatMap((a) => (a.grounded ? [<GroundedResults key={a.id} grounded={a.grounded} />] : []))
      )}
    </div>
  );
}

function ActivityLine({ activity, detailed }: { activity: Activity; detailed?: boolean }) {
  const Icon = { running: Loader2, done: Check, failed: X, refused: CircleSlash }[activity.state];
  return (
    <div>
      <div
        data-testid="activity"
        data-state={activity.state}
        className="flex items-center gap-2 text-xs text-muted-foreground"
      >
        <Icon className={cn("size-3.5 shrink-0", activity.state === "running" && "animate-spin")} />
        <span className="truncate font-mono">{activity.label}</span>
      </div>
      {detailed && activity.detail && (
        <pre
          data-testid="activity-detail"
          className="mt-0.5 ml-5.5 whitespace-pre-wrap break-all font-mono text-[11px] text-muted-foreground/80"
        >
          {activity.detail}
        </pre>
      )}
      {detailed && activity.error && (
        <p data-testid="activity-error" className="mt-0.5 ml-5.5 whitespace-pre-wrap text-[11px] text-destructive/80">
          {activity.error}
        </p>
      )}
      {activity.grounded && <GroundedResults grounded={activity.grounded} />}
    </div>
  );
}

/**
 * What a search made with Gemini found, in every style, folded until the
 * maker opens it (Q437): the results as the agent read them, unchanged, and
 * Google's Search Suggestions with them, which its terms ask to show together
 * to whoever searched (Q424).
 */
function GroundedResults({ grounded }: { grounded: Grounded }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="grounded" className="mt-0.5 ml-5.5">
      <Tip text={open ? t.conversation.hideGrounded : t.conversation.showGrounded}>
        <button
          type="button"
          data-testid="grounded-toggle"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground"
        >
          <ChevronRight className={cn("size-3 transition-transform", open && "rotate-90")} />
          {t.conversation.groundedResults}
        </button>
      </Tip>
      {open && (
        <div className="mt-1 space-y-1">
          <p
            data-testid="grounded-text"
            className="whitespace-pre-wrap break-words pl-4.5 text-[11px] leading-relaxed text-muted-foreground"
          >
            {grounded.text}
          </p>
          <SearchSuggestions html={grounded.suggestions} />
        </div>
      )}
    </div>
  );
}

/**
 * Google's Search Suggestions, as Google gives them. Their HTML runs in a
 * frame of its own with no script and no access to the interface; their links
 * open in the maker's browser.
 */
function SearchSuggestions({ html }: { html: string }) {
  return (
    <iframe
      data-testid="search-suggestions"
      title="Google Search Suggestions"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={`<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{margin:0}</style>${html}`}
      className="ml-4.5 block h-16 w-[calc(100%-1.125rem)] border-0"
    />
  );
}

const CONNECT = "connect-another-account";

/** The model and effort selectors (decisions: kept per project, changed at any moment). */
function ModelControls({
  project,
  status,
  newSettings,
  onNewSettings,
  working = false,
  noPlan = false,
}: {
  project: ProjectInfo | null;
  status: AgentStatus;
  newSettings: NewSettings;
  onNewSettings: (settings: NewSettings) => void;
  /** Whether the agent works: the mode waits for its next message (Q286). */
  working?: boolean;
  noPlan?: boolean;
}) {
  // A choice on its way to the main process, shown until the project says it.
  const [sent, setSent] = useState<{ projectId?: string; model?: string; effort?: Effort; mode?: AgentMode }>({});
  const pending = sent.projectId === project?.id ? sent : {};
  const model = pending.model ?? project?.model ?? newSettings.model;
  const effort = pending.effort ?? project?.effort ?? newSettings.effort;
  const mode = pending.mode ?? (project ? (project.mode ?? "build") : newSettings.mode);
  const models = status.models;
  const choice = models.find((m) => m.id === model);
  const efforts = effortsOf(models, model);

  const change = (asked: { model?: string; effort?: Effort; mode?: AgentMode }) => {
    // A model that lacks the effort chosen gets the one shown for it, as the settings do.
    const kept = asked.model && !asked.effort ? effortFor(effortsOf(models, asked.model), effort) : undefined;
    const next = kept ? { ...asked, effort: kept } : asked;
    if (!project) return onNewSettings({ model, effort, mode, ...next });
    setSent({ projectId: project.id, ...next });
    const done = () => setSent({});
    // The effort first: a model change may start a new agent, which takes the project's effort then.
    if (next.effort) void spaka.invoke("agent:set-effort", next.effort).finally(done);
    if (next.model) void spaka.invoke("agent:set-model", next.model).finally(done);
    if (next.mode) void spaka.invoke("agent:set-mode", next.mode).finally(done);
  };

  return (
    <>
      <NativeSelect
        aria-label={t.conversation.model}
        data-testid="model-select"
        size="xs"
        variant="ghost"
        className="text-muted-foreground"
        // As wide as its longest model: it shrinks before the send and stop buttons are pushed out of the box.
        wrapperClassName="min-w-0 shrink"
        disabled={!models.length}
        value={model}
        onChange={(event) => {
          if (event.target.value === CONNECT) return void spaka.invoke("settings:open", "agent");
          change({ model: event.target.value });
        }}
      >
        {!choice && <option value={model}>{modelName(status, model)}</option>}
        <ModelOptions models={models} />
        <option value={CONNECT}>{t.accounts.connectAnother}</option>
      </NativeSelect>
      {efforts.length > 0 && (
        <NativeSelect
          aria-label={t.conversation.effort}
          data-testid="effort-select"
          size="xs"
          variant="ghost"
          className="text-muted-foreground"
          wrapperClassName="shrink-0"
          value={efforts.includes(effort) ? effort : (effortFor(efforts, effort) ?? effort)}
          onChange={(event) => change({ effort: event.target.value as Effort })}
        >
          {efforts.map((level) => (
            <option key={level} value={level}>
              {t.conversation.efforts[level]}
            </option>
          ))}
        </NativeSelect>
      )}
      {!noPlan && (
        <NativeSelect
          aria-label={t.conversation.mode}
          title={t.conversation.planHint}
          data-testid="mode-select"
          size="xs"
          variant="ghost"
          className={cn("text-muted-foreground", mode === "plan" && "text-foreground")}
          wrapperClassName="shrink-0"
          disabled={working}
          value={mode}
          onChange={(event) => change({ mode: event.target.value as AgentMode })}
        >
          {(["build", "plan"] as const).map((m) => (
            <option key={m} value={m}>
              {t.conversation.modes[m]}
            </option>
          ))}
        </NativeSelect>
      )}
    </>
  );
}
