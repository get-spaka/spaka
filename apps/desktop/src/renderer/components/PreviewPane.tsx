import {
  Ellipsis,
  Eye,
  Globe,
  LayoutGrid,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Monitor,
  MousePointer2,
  MoveHorizontal,
  RotateCw,
  RotateCwSquare,
  Send,
  Smartphone,
  Square,
  Tablet,
  Upload,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  DeviceView,
  HistoryEntry,
  PreviewMode,
  PreviewState,
  PreviewZoom,
  PreviewZoomReady,
  ProjectInfo,
  Rect,
} from "../../shared/ipc";
import { UNDO_FOR } from "../../shared/undo";
import { workingPillStyle } from "../../shared/working-pill";
import { useCommands } from "../hooks/useCommand";
import { useComments } from "../hooks/useMain";
import { spaka } from "../lib/bridge";
import { BEZEL as BEZEL_COLORS, PAGE_WHITE } from "../lib/colors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { stillToAdapt, useAdaptation } from "./AdaptationBar";
import { GitSyncButton, GitSyncNotice, useGitSync } from "./GitSyncBar";
import { HistoryButtons, HistoryList } from "./HistoryPanel";
import { PagesGrid, pageName } from "./PagesGrid";
import { PublishDialog } from "./PublishDialog";
import { PublishPopover, PublishStateButton, usePublishState } from "./PublishState";
import { Button, pressedClass } from "./ui/button";
import { NativeSelect } from "./ui/native-select";
import { Tip, TipOverPage } from "./ui/tip";

/**
 * The devices the preview can show (Q110), in portrait: an iPad Air and an
 * iPhone 15, with the roundness of their screens' corners.
 */
const DEVICES = {
  fit: undefined,
  tablet: { width: 820, height: 1180, radius: 18 },
  phone: { width: 393, height: 852, radius: 47 },
} as const;
/**
 * The widths of the bar: the page fitted to the column, as wide as it is;
 * a computer's screen, zoomed out to fit the column; and the devices.
 */
type Width = keyof typeof DEVICES | "desktop";
/** A computer's screen's width, at which "desktop" lays the page out before drawing it smaller. */
export const DESKTOP_WIDTH = 1440;
const deviceOf = (width: Width) => (width === "desktop" ? undefined : DEVICES[width]);

/**
 * A computer's page in the whole area, drawn smaller: laid out
 * DESKTOP_WIDTH pixels wide and as tall as the area allows at that scale. None when the
 * area is that wide already: the page is then at its own size.
 */
export function desktopLayout(area: { width: number; height: number }): DeviceView | undefined {
  if (area.width >= DESKTOP_WIDTH) return undefined;
  const scale = Math.max(0.1, Math.round((area.width / DESKTOP_WIDTH) * 1000) / 1000);
  return { width: DESKTOP_WIDTH, height: Math.round(area.height / scale), scale, radius: 0, mobile: false };
}
/** Room around a device, and its bezel. */
const ROOM = 24;
const BEZEL = 8;

/** Where a device goes in the area, drawn smaller to fit it whole. */
export function deviceLayout(
  area: { x: number; y: number; width: number; height: number },
  device: { width: number; height: number; radius: number },
  landscape: boolean,
): { rect: { x: number; y: number; width: number; height: number }; view: DeviceView } {
  const [w, h] = landscape ? [device.height, device.width] : [device.width, device.height];
  const room = ROOM + BEZEL;
  const scale = Math.min(1, (area.width - 2 * room) / w, (area.height - 2 * room) / h);
  const s = Math.max(0.1, scale);
  const width = Math.round(w * s);
  const height = Math.round(h * s);
  return {
    rect: {
      x: Math.round(area.x + (area.width - width) / 2),
      y: Math.round(area.y + (area.height - height) / 2),
      width,
      height,
    },
    view: { width: w, height: h, scale: Math.round(s * 1000) / 1000, radius: device.radius * s },
  };
}

/**
 * The preview column. The page itself is a native view the main process lays
 * over the area below the bar; this component tells it where that area is.
 */
export function PreviewPane({
  project,
  state,
  working,
  covered,
  layoutKey,
  history,
  onNeed,
  previewOnly = false,
  onPreviewOnly,
  waiting = false,
  hidden = false,
  onSiteSettings,
}: {
  project: ProjectInfo | null;
  state: PreviewState;
  history: HistoryEntry[];
  working: boolean;
  /** Something is shown over the whole window: the native page view, which would stay on top, is hidden. */
  covered: boolean;
  layoutKey: unknown;
  /** The width, in CSS pixels, the project's panel and this column need side by side, the bar made compact. */
  onNeed?: (width: number) => void;
  /** The page alone, at the window's whole width, without the sidebar and the conversation. */
  previewOnly?: boolean;
  onPreviewOnly?: (on: boolean) => void;
  /** The agent waits for the maker's answer. */
  waiting?: boolean;
  /** A record is shown in its place (Q651): kept, as it was, for when it comes back. */
  hidden?: boolean;
  /** Opens the website's settings, where its Git sync is (Q736). */
  onSiteSettings?: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const sentWidth = useRef(0);
  // Too narrow for the bar's buttons, in two steps: first "Publish" loses its label (1), then the view, the
  // mode and the screen go into one menu too (2).
  const [fold, setFold] = useState<0 | 1 | 2>(0);
  const compact = fold === 2;
  // The bar's natural width at each step before the current one, to unfold when there is room for it again.
  const foldWidths = useRef([0, 0]);
  const needRef = useRef(onNeed);
  needRef.current = onNeed;
  const [exporting, setExporting] = useState(false);
  // The Publish button's popover once the website is online (Q591), over the same picture of the page.
  const [popoverOpen, setPopoverOpen] = useState(false);
  // Under the publish dialog, a picture of the page where it was (Q392): the native view, hidden meanwhile, would cover the dialog.
  const placed = useRef<{ x: number; y: number; width: number; height: number; radius: number }>(undefined);
  const [picture, setPicture] = useState<{ url: string; at: NonNullable<typeof placed.current> } | null>(null);
  const openPublish = async (over: "dialog" | "popover" = "dialog") => {
    const url = await spaka.invoke("preview:snapshot").catch(() => null);
    // The native views gone before the dialog is drawn: the "All pages" live thumbnail stayed over it while it faded in.
    await spaka.invoke("preview:cover").catch(() => {});
    setPicture(url && placed.current ? { url, at: placed.current } : null);
    if (over === "popover") setPopoverOpen(true);
    else setExporting(true);
  };
  const closePublish = () => {
    setExporting(false);
    setPicture(null);
  };
  const closePopover = () => {
    setPopoverOpen(false);
    setPicture(null);
  };
  // During a template's adaptation, the pages still showing its contents (Q305).
  const adaptation = useAdaptation(project?.id);
  const toAdapt = useMemo(() => new Set(stillToAdapt(adaptation).map((s) => s.route)), [adaptation]);
  const [width, setWidth] = useState<Width>("fit");
  const [landscape, setLandscape] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // "Menu deleted · Undo" (Q137), for a few seconds after a page is deleted from its thumbnail.
  const [deleted, setDeleted] = useState<{ route: string; name?: string; at: number }>();
  useEffect(
    () => spaka.on("preview:page-deleted", ({ route, name }) => setDeleted({ route, name, at: Date.now() })),
    [],
  );
  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(undefined), UNDO_FOR);
    return () => clearTimeout(timer);
  }, [deleted]);
  // The zoom between the page and the thumbnails (Q133): a picture moved from one place to the other.
  const pendingZoom = useRef<PreviewZoom>(undefined);
  const [zoom, setZoom] = useState<Zoom>();
  const seen = useRef({ rects: {} as Record<string, Rect>, pictures: {} as Record<string, string> });
  // biome-ignore lint/correctness/useExhaustiveDependencies: another website's pictures are not this one's
  useLayoutEffect(() => {
    seen.current = { rects: {}, pictures: {} };
  }, [project?.id]);
  // The page zoomed to is drawn, out of sight: the zoom may land (Q142).
  const pendingReady = useRef<PreviewZoomReady>(undefined);
  useEffect(() => {
    const offs = [
      spaka.on("preview:zoom", (z) => {
        pendingZoom.current = z;
        pendingReady.current = undefined;
      }),
      spaka.on("preview:zoom-ready", (r) => {
        pendingReady.current = r;
        setZoom((z) => (z && !z.toGrid && z.route === r.route ? { ...z, ready: true } : z));
      }),
      // The page view is in place, over the zoom's picture: two frames later the picture goes.
      spaka.on("preview:placed", () =>
        requestAnimationFrame(() => requestAnimationFrame(() => setZoom((z) => (z?.landed ? undefined : z)))),
      ),
    ];
    return () => {
      for (const off of offs) off();
    };
  }, []);
  // A page view that is never said to be in place does not keep the picture.
  const landed = !!zoom?.landed;
  useEffect(() => {
    if (!landed) return;
    const timer = setTimeout(() => setZoom((z) => (z?.landed ? undefined : z)), 400);
    return () => clearTimeout(timer);
  }, [landed]);
  // The preview's own size, which thumbnails are pictured at (Q142); not followed while it is being resized.
  const [panel, setPanel] = useState<{ width: number; height: number }>();
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      const r = element.getBoundingClientRect();
      // Hidden (a record in the page's place, Q651, Q713), the area has no size: the last one is kept, as the
      // thumbnails shown again at once are pictured at it, and a page cannot be pictured at no size.
      if (r.width < 1 || r.height < 1) return;
      setPanel((p) =>
        p && p.width === Math.round(r.width) && p.height === Math.round(r.height)
          ? p
          : { width: Math.round(r.width), height: Math.round(r.height) },
      );
    };
    measure();
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 250);
    });
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  // Where the device's frame is drawn, under the native view, relative to the area.
  const [frame, setFrame] = useState<{ x: number; y: number; width: number; height: number; radius: number }>();
  const comments = useComments(project?.id);
  const dialogOpen = exporting && project !== null;
  // The page is a picture while the dialog or the popover is over it.
  const pageHidden = (exporting || popoverOpen) && project !== null;
  const published = usePublishState(project?.id, history, pageHidden);
  const synced = useGitSync(project?.id);
  // The Publish button: the dialog the first time, the popover once online (Q591).
  const onPublish = () => {
    if (popoverOpen) return closePopover();
    void openPublish(published.status ? "popover" : "dialog");
  };
  // Every page as thumbnails (Q128), once the website has two (Q140).
  const pageCount = state.routes.filter((r) => !r.generated).length;
  const pagesView = !!project && state.view === "pages" && pageCount >= 2;
  // The menus' items and their shortcuts (Q335): what the bar's buttons do, when they are shown.
  const shown = !!project && state.routes.length > 0;
  useCommands({
    publish: () => shown && onPublish(),
    "screen-fit": () => shown && setWidth("fit"),
    "screen-desktop": () => shown && setWidth("desktop"),
    "screen-tablet": () => shown && setWidth("tablet"),
    "screen-phone": () => shown && setWidth("phone"),
    "all-pages": () =>
      project && pageCount >= 2 && void spaka.invoke("preview:set-view", state.view === "pages" ? "page" : "pages"),
    "mode-edit": () => shown && void spaka.invoke("preview:set-mode", "edit"),
    "mode-comment": () => shown && void spaka.invoke("preview:set-mode", "comment"),
    "mode-visitor": () => shown && void spaka.invoke("preview:set-mode", "visitor"),
    "reload-preview": () => project && void spaka.invoke("preview:reload"),
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new project closes the dialog
  useLayoutEffect(() => {
    setExporting(false);
    setPopoverOpen(false);
  }, [project?.id]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: layoutKey says when the columns before the area changed
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    // The native page view would cover the dialog: it is hidden while the dialog is open.
    if (pageHidden || covered || hidden) {
      setFrame(undefined);
      spaka.send("preview:bounds", null);
      return;
    }
    // Under the thumbnails and during a zoom, the page is kept drawn at its size, out of sight (Q142).
    const parked = pagesView || (!!zoom && !zoom.landed);
    const send = () => {
      const r = element.getBoundingClientRect();
      const device = deviceOf(width);
      const desktop = width === "desktop" ? desktopLayout(r) : undefined;
      if (!device) {
        setFrame(undefined);
        placed.current = { x: 0, y: 0, width: r.width, height: r.height, radius: 0 };
        spaka.send(
          "preview:bounds",
          {
            x: Math.round(r.x),
            y: Math.round(r.y),
            width: Math.round(r.width),
            height: Math.round(r.height),
          },
          desktop,
          undefined,
          parked,
        );
        return;
      }
      // A tablet or a phone at its own size, smaller if the column is, centred (Q110).
      const { rect, view } = deviceLayout(r, device, landscape);
      placed.current = {
        x: rect.x - r.x,
        y: rect.y - r.y,
        width: rect.width,
        height: rect.height,
        radius: view.radius,
      };
      setFrame(
        parked
          ? undefined
          : {
              x: rect.x - r.x - BEZEL,
              y: rect.y - r.y - BEZEL,
              width: rect.width + 2 * BEZEL,
              height: rect.height + 2 * BEZEL,
              radius: view.radius + BEZEL,
            },
      );
      spaka.send(
        "preview:bounds",
        rect,
        view,
        {
          x: Math.round(r.x),
          y: Math.round(r.y),
          width: Math.round(r.width),
          height: Math.round(r.height),
        },
        parked,
      );
    };
    send();
    const observer = new ResizeObserver(send);
    observer.observe(element);
    window.addEventListener("resize", send);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", send);
    };
    // The area also moves when the columns before it change width.
  }, [layoutKey, pageHidden, covered, hidden, width, landscape, historyOpen, pagesView, !!zoom && !zoom.landed]);

  // Where the page is shown in the page view, in the window.
  const pageRect = (): Rect | undefined => {
    const r = area.current?.getBoundingClientRect();
    if (!r) return undefined;
    const device = deviceOf(width);
    return device ? deviceLayout(r, device, landscape).rect : { x: r.x, y: r.y, width: r.width, height: r.height };
  };
  // On going between the page and the thumbnails, the zoom the main process announced (Q133).
  const wasPagesView = useRef(pagesView);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the view changes
  useLayoutEffect(() => {
    const was = wasPagesView.current;
    wasPagesView.current = pagesView;
    const z = pendingZoom.current;
    if (was === pagesView || !z) return;
    pendingZoom.current = undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const page = pageRect();
    if (!page) return;
    if (pagesView && z.to === "pages" && z.url) {
      const cell = area.current?.querySelector(`[data-route="${CSS.escape(z.route)}"] button`);
      if (!cell) return;
      const r = cell.getBoundingClientRect();
      setZoom({
        route: z.route,
        toGrid: true,
        page,
        cell: { x: r.x, y: r.y, width: r.width, height: r.height },
        shot: z.url,
        thumb: seen.current.pictures[z.route],
        ready: true,
        landing: z.route,
      });
    } else if (!pagesView && z.to === "page") {
      const cell = seen.current.rects[z.route];
      const thumb = seen.current.pictures[z.route];
      const ready = pendingReady.current?.route === z.route;
      if (cell && thumb) setZoom({ route: z.route, toGrid: false, page, cell, thumb, ready });
    }
  }, [pagesView]);

  // The bar's buttons side by side: compact when they do not fit in its width, and the window never narrower
  // than the project's panel and the compact bar (main), nor narrower than both with the sidebar beside them (App).
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const gap = Number.parseFloat(style.columnGap) || 0;
      const items = [...el.children].filter((c) => !(c as HTMLElement).dataset.spacer) as HTMLElement[];
      const widthOf = (list: HTMLElement[]) => list.reduce((sum, c) => sum + c.getBoundingClientRect().width + gap, 0);
      const natural =
        Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight) + widthOf(items) - gap;
      // The narrowest bar, everything folded: the menu's button, 32 pixels and its gap, in the place of the
      // buttons it holds, and "Publish" an icon of 32 pixels.
      let compactWidth = natural;
      if (fold < 2) {
        foldWidths.current[fold] = natural;
        const folded = items.filter((c) => c.dataset.collapse !== undefined);
        if (folded.length) compactWidth -= widthOf(folded) - 32 - gap;
      }
      if (fold === 0) {
        const publish = items.find((c) => c.dataset.testid === "export-open");
        if (publish) compactWidth -= publish.getBoundingClientRect().width - 32;
      }
      const available = el.clientWidth;
      let next = fold;
      if (available < natural && fold < 2) next = (fold + 1) as 1 | 2;
      else if (fold > 0 && available >= (foldWidths.current[fold - 1] ?? 0)) next = (fold - 1) as 0 | 1;
      if (next !== fold) setFold(next);
      const panel = document.querySelector('[data-testid="conversation"]')?.getBoundingClientRect().width ?? 0;
      const need = Math.ceil(panel + compactWidth);
      if (need === sentWidth.current) return;
      sentWidth.current = need;
      spaka.send("window:min-width", need);
      needRef.current?.(need);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const c of el.children) observer.observe(c);
    return () => observer.disconnect();
  });
  // No website shown: the window's narrowest is its own again.
  useEffect(
    () => () => {
      spaka.send("window:min-width", 0);
      needRef.current?.(0);
    },
    [],
  );
  const openBarMenu = async (button: HTMLElement) => {
    const r = button.getBoundingClientRect();
    const choice = await spaka.invoke(
      "preview:bar-menu",
      {
        view: pageCount >= 2 ? state.view : null,
        mode: state.mode,
        width,
        landscape: deviceOf(width) ? landscape : null,
      },
      { x: r.left, y: r.bottom + 4 },
    );
    if (choice === "view-page" || choice === "view-pages")
      void spaka.invoke("preview:set-view", choice === "view-page" ? "page" : "pages");
    else if (choice === "mode-edit" || choice === "mode-comment" || choice === "mode-visitor")
      void spaka.invoke("preview:set-mode", choice.slice(5) as PreviewMode);
    else if (
      choice === "screen-fit" ||
      choice === "screen-desktop" ||
      choice === "screen-tablet" ||
      choice === "screen-phone"
    )
      setWidth(choice.slice(7) as Width);
    else if (choice === "rotate") setLandscape((l) => !l);
  };

  return (
    <main
      data-testid="preview"
      data-tour="page"
      className={cn("flex min-h-0 min-w-0 flex-1 flex-col bg-muted/40", hidden && "hidden")}
    >
      {/* Below the bar, the page's native view would cover its tips: the main process draws them above it. */}
      <TipOverPage.Provider value={true}>
        <div
          ref={bar}
          className={cn(
            "drag-region flex h-13 shrink-0 items-center gap-2 border-b bg-background px-3 overlay:pr-controls-3",
            // Room for the window's buttons, the columns before it being hidden.
            previewOnly && "pl-20 overlay:pl-controls-3",
          )}
        >
          {project && state.routes.length > 0 && (
            <div className="no-drag relative flex items-center">
              <Globe className="pointer-events-none absolute left-2 z-10 size-3.5 text-muted-foreground" />
              <NativeSelect
                aria-label={t.preview.pages}
                size="xs"
                data-testid="page-select"
                value={state.route ?? ""}
                onChange={(event) => {
                  const route = event.target.value;
                  void spaka.invoke("preview:set-view", "page").then(() => spaka.invoke("preview:navigate", route));
                }}
                className="field-sizing-content bg-background pl-7 font-medium hover:bg-accent"
              >
                {state.route !== null && !state.routes.some((r) => r.route === state.route) && (
                  <option value={state.route}>{state.route}</option>
                )}
                {state.routes
                  .filter((r) => !r.group)
                  .map((r) => (
                    <option key={r.route} value={r.route}>
                      {r.route}
                    </option>
                  ))}
                {[...new Set(state.routes.flatMap((r) => (r.group ? [r.group] : [])))].map((group) => (
                  <optgroup key={group} label={group}>
                    {state.routes
                      .filter((r) => r.group === group)
                      .map((r) => (
                        <option key={r.route} value={r.route}>
                          {r.route}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </div>
          )}
          {/* The conversation hidden, what the agent does stays in sight, and brings it back. */}
          {previewOnly && (working || waiting) && (
            <Button
              variant="outline"
              size="sm"
              className="no-drag h-7"
              tip={t.preview.backToConversation}
              data-testid="preview-only-agent"
              onClick={() => onPreviewOnly?.(false)}
            >
              <span className={cn("size-1.5 rounded-full bg-primary", !waiting && "animate-pulse")} />
              {waiting ? t.preview.agentAsks : t.preview.agentWriting}
            </Button>
          )}
          <div className="flex-1" data-spacer />
          {deleted && (
            <div
              data-testid="page-deleted"
              className="no-drag flex items-center gap-2 rounded-md bg-foreground py-1 pr-1 pl-2.5 text-xs text-background"
            >
              {t.preview.pageDeleted(pageName(deleted.route, deleted.name))}
              <Tip text={t.preview.undoDelete}>
                <button
                  type="button"
                  data-testid="page-deleted-undo"
                  onClick={() => {
                    setDeleted(undefined);
                    void spaka.invoke("history:undo");
                  }}
                  className="rounded px-1.5 py-0.5 font-medium hover:bg-background/20"
                >
                  {t.preview.undo}
                </button>
              </Tip>
            </div>
          )}
          {!compact && project && pageCount >= 2 && (
            <div
              data-collapse
              className="no-drag flex items-center gap-px rounded-md border p-0.5"
              data-testid="preview-view"
            >
              {(
                [
                  ["page", Square, t.preview.pageViewTip, undefined],
                  ["pages", LayoutGrid, t.preview.allPagesTip, "all-pages"],
                ] as const
              ).map(([view, Icon, tip, command]) => (
                <Button
                  key={view}
                  variant="ghost"
                  size="icon-sm"
                  className={cn("h-6 w-8 text-muted-foreground", state.view === view && pressedClass)}
                  tip={tip}
                  command={command}
                  aria-pressed={state.view === view}
                  data-testid={`view-${view}`}
                  onClick={() => void spaka.invoke("preview:set-view", view)}
                >
                  <Icon />
                </Button>
              ))}
            </div>
          )}
          {!compact && project && state.routes.length > 0 && (
            <>
              <div
                data-collapse
                className="no-drag flex items-center gap-px rounded-md border p-0.5"
                data-testid="preview-mode"
              >
                {(
                  [
                    ["edit", MousePointer2, t.preview.editMode],
                    ["comment", MessageSquarePlus, t.preview.commentMode],
                    ["visitor", Eye, t.preview.visitorMode],
                  ] as const
                ).map(([mode, Icon, tip]) => (
                  <Button
                    key={mode}
                    variant="ghost"
                    size="icon-sm"
                    className={cn("h-6 w-8 text-muted-foreground", state.mode === mode && pressedClass)}
                    tip={tip}
                    command={`mode-${mode}`}
                    aria-pressed={state.mode === mode}
                    data-testid={`mode-${mode}`}
                    onClick={() => void spaka.invoke("preview:set-mode", mode)}
                  >
                    <Icon />
                  </Button>
                ))}
              </div>
              <div
                data-collapse
                className="no-drag flex items-center gap-px rounded-md border p-0.5"
                data-testid="preview-width"
              >
                {(
                  [
                    ["fit", MoveHorizontal, t.preview.fit],
                    ["desktop", Monitor, t.preview.desktop(DESKTOP_WIDTH)],
                    ["tablet", Tablet, t.preview.tablet],
                    ["phone", Smartphone, t.preview.phone],
                  ] as const
                ).map(([w, Icon, tip]) => (
                  <Button
                    key={w}
                    variant="ghost"
                    size="icon-sm"
                    className={cn("h-6 w-8 text-muted-foreground", width === w && pressedClass)}
                    tip={tip}
                    command={`screen-${w}`}
                    aria-pressed={width === w}
                    data-testid={`width-${w}`}
                    onClick={() => setWidth(w)}
                  >
                    <Icon />
                  </Button>
                ))}
                {/* Always there, so the buttons do not move when the screen changes; a desktop screen does not turn. */}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={cn("h-6 w-8 text-muted-foreground", !!deviceOf(width) && landscape && pressedClass)}
                  tip={!deviceOf(width) ? t.preview.noLandscape : landscape ? t.preview.portrait : t.preview.landscape}
                  disabled={!deviceOf(width)}
                  aria-pressed={!!deviceOf(width) && landscape}
                  data-testid="rotate"
                  onClick={() => setLandscape((l) => !l)}
                >
                  <RotateCwSquare />
                </Button>
              </div>
            </>
          )}
          {compact && project && state.routes.length > 0 && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="no-drag"
              tip={t.preview.barMenu.tip}
              data-testid="bar-menu"
              onClick={(event) => void openBarMenu(event.currentTarget)}
            >
              <Ellipsis />
            </Button>
          )}
          {onPreviewOnly && (
            <Button
              variant="ghost"
              size="icon-sm"
              className={cn("no-drag h-7 w-8 text-muted-foreground", previewOnly && pressedClass)}
              tip={previewOnly ? t.preview.backToConversation : t.preview.previewOnly}
              command="preview-only"
              aria-pressed={previewOnly}
              data-testid="preview-only"
              onClick={() => onPreviewOnly(!previewOnly)}
            >
              {previewOnly ? <Minimize2 /> : <Maximize2 />}
            </Button>
          )}
          {/* At the phone's width the page's own send bar does not fit: it is here instead (Q95). */}
          {project && width === "phone" && comments.length > 0 && (
            <Button
              size="sm"
              className="no-drag h-7"
              disabled={working}
              tip={working ? t.comments.waitForAgent : t.comments.sendTitle}
              onClick={() => void spaka.invoke("comments:send")}
              data-testid="comments-send"
            >
              <Send />
              {t.comments.sendShort(comments.length)}
            </Button>
          )}
          {project && synced && (
            <GitSyncButton status={synced} folded={fold > 0} onSettings={() => onSiteSettings?.()} />
          )}
          {project && state.routes.length > 0 && published.status && (
            <PublishPopover
              status={published.status}
              run={published.run}
              projectName={project.name}
              open={popoverOpen}
              onOpenChange={(open) => {
                if (open) return;
                closePopover();
                published.settle();
              }}
              onPublish={() => void published.publish()}
              onDetails={() => {
                setPopoverOpen(false);
                setExporting(true);
              }}
              anchor={
                <PublishStateButton
                  status={published.status}
                  run={published.run}
                  folded={fold > 0}
                  open={popoverOpen}
                  onClick={onPublish}
                />
              }
            />
          )}
          {project && state.routes.length > 0 && !published.status && (
            <Button
              variant="outline"
              size={fold > 0 ? "icon-sm" : "sm"}
              className={cn("no-drag h-7", fold > 0 && "w-8")}
              onClick={() => void openPublish()}
              tip={t.preview.publishTip}
              aria-label={fold > 0 ? t.preview.publish : undefined}
              command="publish"
              data-testid="export-open"
              data-tour="publish"
            >
              <Upload />
              {fold === 0 && t.preview.publish}
            </Button>
          )}
          {project && (
            <HistoryButtons
              entries={history}
              disabled={working}
              open={historyOpen}
              onToggle={() => setHistoryOpen((o) => !o)}
            />
          )}
          {project && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="no-drag"
              tip={t.preview.reload}
              command="reload-preview"
              onClick={() => void spaka.invoke("preview:reload")}
            >
              <RotateCw className={state.loading ? "animate-spin" : undefined} />
            </Button>
          )}
        </div>
      </TipOverPage.Provider>
      <GitSyncNotice status={synced} onSettings={() => onSiteSettings?.()} />
      <div className="flex min-h-0 flex-1">
        <div
          ref={area}
          data-tour-area
          data-native-view
          className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-2 px-8 text-center"
        >
          {frame && state.route !== null && (
            <div
              data-testid="device-frame"
              aria-hidden
              className={cn("absolute shadow-xl ring-1", BEZEL_COLORS)}
              style={{
                left: frame.x,
                top: frame.y,
                width: frame.width,
                height: frame.height,
                borderRadius: frame.radius,
              }}
            />
          )}
          {pagesView ? (
            <PagesGrid
              state={state}
              device={deviceOf(width)}
              landscape={landscape}
              hidden={pageHidden || covered || hidden || !!zoom}
              layoutKey={`${String(layoutKey)}-${historyOpen}`}
              seen={seen}
              landing={zoom?.landing}
              panel={panel}
              toAdapt={toAdapt}
            />
          ) : zoom ? null : (
            <>
              <h2 className="text-base font-medium">{project ? t.preview.emptyTitle : t.preview.noProjectTitle}</h2>
              <p className="max-w-80 text-sm text-muted-foreground">
                {project ? (working ? t.preview.emptyWorking : t.preview.emptyText) : t.preview.noProjectText}
              </p>
              {project && working && !waiting && state.routes.length === 0 && <EmptyWorking />}
            </>
          )}
          {zoom && (
            <ZoomPicture
              zoom={zoom}
              // To the grid it is over; to a page, the page view is put in place first, over the picture.
              onDone={() => setZoom((z) => (z && !z.toGrid ? { ...z, landed: true } : undefined))}
            />
          )}
          {pageHidden && picture && (
            <img
              data-testid="publish-page-picture"
              src={picture.url}
              alt=""
              aria-hidden
              draggable={false}
              className="absolute object-cover object-top"
              style={{
                left: picture.at.x,
                top: picture.at.y,
                width: picture.at.width,
                height: picture.at.height,
                borderRadius: picture.at.radius,
              }}
            />
          )}
          {dialogOpen && <PublishDialog project={project} working={working} onClose={closePublish} />}
        </div>
        {project && historyOpen && (
          <HistoryList entries={history} disabled={working} onRestore={() => setHistoryOpen(false)} />
        )}
      </div>
    </main>
  );
}

/**
 * A zoom between the page and a thumbnail (Q133): `page` is where the page is
 * shown, `cell` its thumbnail; `shot` a picture of the page as it was shown
 * (going to the thumbnails), `thumb` the thumbnail's picture. To a page, it lands once the page is `ready` (Q142).
 */
type Zoom = {
  route: string;
  toGrid: boolean;
  page: Rect;
  cell: Rect;
  shot?: string;
  thumb?: string;
  ready: boolean;
  landing?: string;
  /** The movement is over and the page view is being put in place: the picture stays under it until it is. */
  landed?: boolean;
};

/**
 * The transforms that make a box at the page's place look like the thumbnail:
 * scaled down until it covers the cell, the rest clipped (the first screen's
 * top, centred), and the thumbnail's picture drawn at the part left.
 */
function cellLook(cell: Rect, page: Rect, radius: number) {
  const k = Math.max(cell.width / page.width, cell.height / page.height);
  const vw = cell.width / k;
  const vh = cell.height / k;
  const cx = (page.width - vw) / 2;
  const cy = page.height - vh;
  return {
    box: `translate(${cell.x - page.x - k * cx}px, ${cell.y - page.y}px) scale(${k})`,
    clip: `inset(0px ${cx}px ${cy}px ${cx}px round ${radius / k}px)`,
    thumb: `translate(${cx}px, 0px) scale(${vw / page.width})`,
  };
}
const PAGE_LOOK = {
  box: "translate(0px, 0px) scale(1)",
  clip: "inset(0px 0px 0px 0px round 0px)",
  thumb: "translate(0px, 0px) scale(1)",
};
const ZOOM_MS = 300;
const ZOOM_EASING = "cubic-bezier(0.2, 0, 0, 1)";

/**
 * Pictures of the page moved from where it was to where it goes in 300 ms
 * (Q133), by transforms only, which the compositor plays even while the
 * interface is busy. To the thumbnails, the picture of the page crossfades
 * into the thumbnail's. To a page, the thumbnail's picture, taken at the
 * preview's size (Q142), grows to it, and lands once the page is drawn.
 */
function ZoomPicture({ zoom, onDone }: { zoom: Zoom; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLImageElement>(null);
  const [moved, setMoved] = useState(false);
  const [faded, setFaded] = useState(false);
  const fades = zoom.toGrid && !!zoom.thumb;
  // biome-ignore lint/correctness/useExhaustiveDependencies: one movement per zoom
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const small = cellLook(zoom.cell, zoom.page, 6);
    const [from, to] = zoom.toGrid ? [PAGE_LOOK, small] : [small, PAGE_LOOK];
    const timing: KeyframeAnimationOptions = { duration: ZOOM_MS, easing: ZOOM_EASING, fill: "both" };
    const animations = [
      element.animate(
        [
          { transform: from.box, clipPath: from.clip },
          { transform: to.box, clipPath: to.clip },
        ],
        timing,
      ),
    ];
    const picture = thumb.current;
    if (picture) {
      animations.push(picture.animate([{ transform: from.thumb }, { transform: to.thumb }], timing));
      // To the thumbnails, the page's picture crossfades into the thumbnail's.
      if (fades) {
        const fade = picture.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 200,
          delay: 100,
          easing: "ease-out",
          fill: "both",
        });
        fade.onfinish = () => setFaded(true);
        animations.push(fade);
      }
    }
    const first = animations[0];
    if (first) first.onfinish = () => setMoved(true);
    return () => {
      for (const a of animations) {
        a.onfinish = null;
        a.cancel();
      }
    };
  }, [zoom.route, zoom.toGrid]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: onDone is new at each rendering of the pane
  useEffect(() => {
    if (!moved || zoom.landed) return;
    if (zoom.ready && (!fades || faded)) return onDone();
    // A page that never says it is drawn is shown all the same.
    const timer = setTimeout(onDone, 1500);
    return () => clearTimeout(timer);
  }, [moved, faded, zoom.ready, zoom.landed, fades]);
  return (
    <div
      ref={box}
      data-testid="preview-zoom"
      data-ready={zoom.ready ? "" : undefined}
      aria-hidden
      className={cn("pointer-events-none fixed z-40 origin-top-left overflow-hidden will-change-transform", PAGE_WHITE)}
      style={{ left: zoom.page.x, top: zoom.page.y, width: zoom.page.width, height: zoom.page.height }}
    >
      {zoom.toGrid && zoom.shot && (
        <img src={zoom.shot} alt="" draggable={false} className="absolute inset-0 h-full w-full max-w-none" />
      )}
      {zoom.thumb && (
        <img
          ref={thumb}
          src={zoom.thumb}
          alt=""
          draggable={false}
          className="absolute top-0 left-0 max-w-none origin-top-left"
          style={{ width: zoom.page.width, height: (zoom.page.width * zoom.cell.height) / zoom.cell.width }}
        />
      )}
    </div>
  );
}

/**
 * The website has no page yet while the agent works (a new one, its first
 * minute): the pill the editor draws in a page is drawn here, over the empty
 * view, in the same place and the same look, with Stop (Q549).
 */
function EmptyWorking() {
  return (
    <>
      {/* Placed by transform alone, as the page's pill is: its rise ends on translate(-50%), which a translate of Tailwind's would add to (Q549). */}
      <style>{`.preview-working { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; }\n${workingPillStyle(".preview-working")}`}</style>
      <div role="status" data-testid="preview-working" className="preview-working">
        <span className="bars" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </span>
        <b>{t.editor.working}</b>
        <Tip text={t.editor.stopTip}>
          <button type="button" onClick={() => void spaka.invoke("conversation:stop")}>
            <svg viewBox="0 0 10 10" aria-hidden>
              <rect width="10" height="10" rx="2" fill="currentColor" />
            </svg>
            <span>{t.editor.stop}</span>
          </button>
        </Tip>
      </div>
    </>
  );
}
