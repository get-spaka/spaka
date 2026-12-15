import { useCallback, useEffect, useState } from "react";
import { isWaiting, isWorking } from "../shared/conversation";
import { type SettingsPage, workingAccount } from "../shared/ipc";
import { AccountsPanel } from "./components/AccountsPanel";
import { Conversation } from "./components/Conversation";
import { FileRecordPane } from "./components/FileRecordPane";
import { MailPane } from "./components/MailPane";
import { MediaPicker } from "./components/MediaPicker";
import { OpenFromGit } from "./components/OpenFromGit";
import { PreviewPane } from "./components/PreviewPane";
import { RecordPane } from "./components/RecordPane";
import { closeHelp, SandboxPanel, useSandboxHelpOpen } from "./components/SandboxPanel";
import { ShortcutsDialog } from "./components/ShortcutsDialog";
import { Sidebar } from "./components/Sidebar";
import { SiteSettings } from "./components/SiteSettings";
import { StartPanel } from "./components/StartPanel";
import { Startup } from "./components/Startup";
import { Tour } from "./components/Tour";
import { TipProvider } from "./components/ui/tip";
import { useWelcome, Welcome } from "./components/Welcome";
import { useCommands } from "./hooks/useCommand";
import {
  useAgentStatus,
  useConnectors,
  useConversation,
  useHistory,
  usePreviewState,
  useProjects,
  useSandbox,
  useSkills,
  useWaiting,
} from "./hooks/useMain";
import { spaka } from "./lib/bridge";
import { usePickRequest } from "./lib/picker";
import { closeShownMail, useShownMail } from "./lib/shown-mail";
import { closeShownRecord, useRecordPage, useShownRecord } from "./lib/shown-record";
import { t } from "./lib/strings";
import { SettingsPanel } from "./settings/SettingsPanel";

export function App() {
  // The sidebar is a column beside the project when the window has room for both; otherwise it opens over
  // the project's panel, until a website is chosen or a click elsewhere, and the window can be as narrow as
  // the project's panel and the preview.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [need, setNeed] = useState(0);
  const windowWidth = useWindowWidth();
  const docked = windowWidth >= SIDEBAR_WIDTH + need;
  const sidebarDocked = docked && sidebarOpen;
  const sidebarShown = docked ? sidebarOpen : drawerOpen;
  const expandSidebar = () => (docked ? setSidebarOpen(true) : setDrawerOpen(true));
  const collapseSidebar = () => (docked ? setSidebarOpen(false) : setDrawerOpen(false));
  // The page alone, at the window's whole width: the sidebar and the conversation are hidden.
  const [previewOnly, setPreviewOnly] = useState(false);
  const { projects, current, loaded } = useProjects();
  const preview = usePreviewState();
  const items = useConversation(current?.id);
  const history = useHistory(current?.id);
  const status = useAgentStatus();
  const sandbox = useSandbox();
  const sandboxHelpOpen = useSandboxHelpOpen();
  const skills = useSkills(current?.id);
  const connectors = useConnectors(current?.id);
  const waiting = useWaiting();
  // The welcome screen at first launch, until an AI account is connected or it is skipped (Q771).
  const welcome = useWelcome();
  // Another website waits for the maker's answer (Q292): said on the button too while the sidebar is hidden.
  const othersWaiting = waiting.some((id) => id !== current?.id);
  // A website's own settings (Q118), over the window.
  const [siteOpen, setSiteOpen] = useState(false);
  const siteShown = siteOpen && !!current;
  // The settings for every website, in a panel over the window (Q123); they open again at the last page.
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The media picker over the window (Q158).
  const picking = usePickRequest();
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("general");
  useEffect(
    () =>
      spaka.on("settings:show", ({ page, toggle }) => {
        if (page) setSettingsPage(page);
        setSettingsOpen((open) => (toggle ? !open : true));
        setSiteOpen(false);
      }),
    [],
  );
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  // The keyboard shortcuts' sheet, from the Help menu (Q335).
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [fromGitOpen, setFromGitOpen] = useState(false);
  // The tour (Q328, Q338): opened by main once the first website is built, or from the Help menu.
  const [tourStep, setTourStep] = useState<number | null>(null);
  const startTour = useCallback(() => {
    if (!current) return;
    setSettingsOpen(false);
    setSiteOpen(false);
    setShortcutsOpen(false);
    // The page itself is one of its steps.
    closeShownRecord();
    closeShownMail();
    void spaka.invoke("preview:set-view", "page");
    setTourStep(0);
  }, [current]);
  useEffect(() => spaka.on("tour:start", startTour), [startTour]);
  const endTour = useCallback((how: "finished" | "skipped") => {
    setTourStep(null);
    void spaka.invoke("tour:seen", how);
  }, []);
  useCommands({
    tour: startTour,
    sidebar: () => {
      if (previewOnly) {
        setPreviewOnly(false);
        expandSidebar();
      } else if (docked) setSidebarOpen((open) => !open);
      else setDrawerOpen((open) => !open);
    },
    "preview-only": () => current && setPreviewOnly((on) => !on),
    // What needs the conversation brings it back.
    "tab-conversation": () => setPreviewOnly(false),
    "tab-blocks": () => setPreviewOnly(false),
    "tab-theme": () => setPreviewOnly(false),
    "tab-content": () => setPreviewOnly(false),
    "new-website": () => void spaka.invoke("projects:close"),
    "open-folder": () => void spaka.invoke("projects:choose-folder"),
    shortcuts: () => setShortcutsOpen((open) => !open),
  });

  // The sidebar over the project closes when the window has room for it again, and when a website opens.
  useEffect(() => {
    if (docked) setDrawerOpen(false);
  }, [docked]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another website, or none
  useEffect(() => setDrawerOpen(false), [current?.id]);
  useEffect(() => {
    if (!drawerOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !(event.target as HTMLElement).closest("input"))
        setDrawerOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawerOpen]);
  // "Ask the agent about it" writes in the conversation: it is shown again.
  useEffect(() => spaka.on("conversation:prefill", () => setPreviewOnly(false)), []);
  // Escape leaves the page at full width, unless a dialog is open (it closes first).
  useEffect(() => {
    if (!previewOnly) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      setPreviewOnly(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewOnly]);
  const fullWidth = previewOnly && !!current;
  // The page at full width hides the conversation, the sandbox's explanation with it: closed, not left
  // open unseen, holding the page's place and the first Escape.
  useEffect(() => {
    if (fullWidth) closeHelp();
  }, [fullWidth]);
  // A record opened in the Content tab, in the page's place (Q651, Q713), or its page under its bar.
  const shownRecord = useShownRecord();
  const recordPage = useRecordPage();
  const recordShown = !!shownRecord && !!current && !fullWidth;
  const fileRecord = recordShown && shownRecord.kind === "file" ? shownRecord : undefined;
  const publishedRecord = recordShown && shownRecord.kind === "published" ? shownRecord : undefined;
  // An e-mail the preview kept, opened there too (Q660).
  const shownMail = useShownMail();
  const mailShown = !recordShown && !!shownMail && !!current && !fullWidth;

  if (!loaded) return <Startup />;
  return (
    <TipProvider>
      <div className="relative flex h-full">
        {sidebarShown &&
          !fullWidth &&
          (docked ? (
            <Sidebar
              onFromGit={() => {
                setDrawerOpen(false);
                setFromGitOpen(true);
              }}
              projects={projects}
              waiting={waiting}
              current={current}
              onCollapse={collapseSidebar}
              onNew={() => {
                setDrawerOpen(false);
                void spaka.invoke("projects:close");
              }}
              onSettings={() => {
                setDrawerOpen(false);
                setSiteOpen(false);
                setSettingsOpen(true);
              }}
              onSiteSettings={async (id) => {
                if (current?.id !== id) await spaka.invoke("projects:open", id);
                setDrawerOpen(false);
                setSettingsOpen(false);
                setSiteOpen(true);
              }}
            />
          ) : (
            <>
              {/* no tip: the whole window beside the sidebar, a click there closes it */}
              <button
                type="button"
                tabIndex={-1}
                aria-label={t.sidebar.collapse}
                data-testid="sidebar-backdrop"
                className="absolute inset-0 z-30 cursor-default"
                onClick={() => setDrawerOpen(false)}
              />
              <div className="absolute inset-y-0 left-0 z-30 flex shadow-xl">
                <Sidebar
                  onFromGit={() => {
                    setDrawerOpen(false);
                    setFromGitOpen(true);
                  }}
                  projects={projects}
                  waiting={waiting}
                  current={current}
                  onCollapse={collapseSidebar}
                  onNew={() => {
                    setDrawerOpen(false);
                    void spaka.invoke("projects:close");
                  }}
                  onSettings={() => {
                    setDrawerOpen(false);
                    setSiteOpen(false);
                    setSettingsOpen(true);
                  }}
                  onSiteSettings={async (id) => {
                    if (current?.id !== id) await spaka.invoke("projects:open", id);
                    setDrawerOpen(false);
                    setSettingsOpen(false);
                    setSiteOpen(true);
                  }}
                />
              </div>
            </>
          ))}
        {current ? (
          <>
            <Conversation
              hidden={fullWidth}
              project={current}
              items={items}
              status={status}
              sidebarOpen={sidebarDocked}
              onExpandSidebar={expandSidebar}
              othersWaiting={othersWaiting}
              onSiteSettings={() => {
                setSettingsOpen(false);
                setSiteOpen(true);
              }}
              preview={preview}
            />
            {/* The page's place: the page, or a record or an e-mail opened in its place (Q651, Q660, Q713). */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {fileRecord && (
                <FileRecordPane key={`${fileRecord.ds.name}/${fileRecord.key}`} shown={fileRecord} page={recordPage} />
              )}
              <PreviewPane
                project={current}
                state={preview}
                working={isWorking(items)}
                covered={siteShown || settingsOpen || shortcutsOpen || fromGitOpen || !!picking || sandboxHelpOpen}
                layoutKey={`${sidebarDocked}:${fullWidth}`}
                onNeed={setNeed}
                history={history}
                previewOnly={fullWidth}
                onPreviewOnly={setPreviewOnly}
                waiting={isWaiting(items)}
                hidden={(recordShown && !(fileRecord && recordPage)) || mailShown}
                onSiteSettings={() => {
                  setSettingsOpen(false);
                  setSiteOpen(true);
                }}
              />
              {publishedRecord && <RecordPane key={publishedRecord.ds.name} shown={publishedRecord} />}
              {mailShown && <MailPane shown={shownMail} />}
            </div>
          </>
        ) : // No website open: the start screen, one large panel (Q245); without Spaka's sandbox, why and its repair
        // (Q819); with no account that works, the accounts (Q774).
        sandbox.failed ? (
          <SandboxPanel
            failed={sandbox.failed}
            checking={sandbox.checking}
            sidebarOpen={sidebarDocked}
            onExpandSidebar={expandSidebar}
            othersWaiting={othersWaiting}
          />
        ) : workingAccount(status) ? (
          <StartPanel
            status={status}
            sidebarOpen={sidebarDocked}
            onExpandSidebar={expandSidebar}
            othersWaiting={othersWaiting}
          />
        ) : (
          <AccountsPanel
            status={status}
            sidebarOpen={sidebarDocked}
            onExpandSidebar={expandSidebar}
            othersWaiting={othersWaiting}
          />
        )}
        {siteShown && current && (
          <SiteSettings
            project={current}
            status={status}
            skills={skills}
            connectors={connectors}
            working={isWorking(items) && !isWaiting(items)}
            onClose={() => setSiteOpen(false)}
          />
        )}
        {picking && <MediaPicker key={picking.id} request={picking} />}
        {tourStep !== null && current && <Tour step={tourStep} onStep={setTourStep} onEnd={endTour} />}
        {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
        {fromGitOpen && <OpenFromGit onClose={() => setFromGitOpen(false)} />}
        {welcome && <Welcome />}
        {settingsOpen && <SettingsPanel page={settingsPage} onPage={setSettingsPage} onClose={closeSettings} />}
      </div>
    </TipProvider>
  );
}

/** The sidebar's width, w-60. */
const SIDEBAR_WIDTH = 240;

function useWindowWidth() {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return width;
}
