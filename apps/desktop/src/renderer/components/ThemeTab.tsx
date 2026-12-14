// The Theme tab (Q93): ready-made palettes, each color, the shape (the
// roundness, buttons, relief, density and borders, Q226) and the fonts. The page follows while a gesture lasts (a colour dragged in the
// picker, the slider moved); theme.css is written once, at its end, as one
// version. Only the theme's core values change; the rest of the file stays.
// A site has One mode or Light & dark (Q564): with Light & dark, the
// selector chooses the mode whose palette is set, the shape and fonts being
// both modes' (Q567).
import { AlertTriangle, BookmarkPlus, EllipsisVertical, Moon, Sun, SunMoon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DeletedPalette, FontChoice, SavedPalette, ThemeMode, ThemeValues } from "../../shared/ipc";
import { contrast, PALETTES, type PaletteColors, parseColor, READ_TOGETHER } from "../../shared/palettes";
import { UNDO_FOR } from "../../shared/undo";
import { spaka } from "../lib/bridge";
import { messageOf } from "../lib/errors";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { RenameField } from "./RenameField";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { NativeSelect } from "./ui/native-select";
import { Tip } from "./ui/tip";

const COLORS = Object.keys(PALETTES[0]!.colors) as (keyof PaletteColors)[];

/** The colors an app written with Basecoat uses (Q716): its grounds, then its accent. The others do nothing there. */
const APP_GROUNDS: (keyof PaletteColors)[] = [
  "--theme-color-surface",
  "--theme-color-surface-alt",
  "--theme-color-border",
  "--theme-color-text",
];
const APP_ACCENT: (keyof PaletteColors)[] = ["--theme-color-primary", "--theme-color-primary-content"];

/** A palette offered as a tile: one of this website's (Site's own, the agent's, Q566) or one of Spaka's. */
/** `saved`: the id of one of the website's palettes kept in its library, which the maker may rename or delete (Q780). */
type Tile = { id: string; name: string; tip?: string; dark?: boolean; colors: ThemeValues; saved?: string };

export function ThemeTab({
  project,
  theme,
  working,
  onAskAgent,
}: {
  /** The open website: a palette deleted or being renamed in another one is not this one's (Q780). */
  project?: string;
  theme: string;
  working: boolean;
  /** Sends the agent a request: a palette, or the two modes (Q565). */
  onAskAgent: (message: string) => void;
}) {
  const [values, setValues] = useState<ThemeValues>({});
  const [fonts, setFonts] = useState<FontChoice[]>([]);
  // The colours of the agent's first design, offered first among the palettes (Q113).
  const [own, setOwn] = useState<ThemeValues>();
  // This website's palettes (Q566), the agent's, kept for this website.
  const [library, setLibrary] = useState<SavedPalette[]>([]);
  const [error, setError] = useState<string>();
  // Light & dark (Q564), and the mode being set (Q567): light on a site with one mode.
  const [lightAndDark, setLightAndDark] = useState(false);
  // An app's tab (Q716): its six colors and its states, made from the background.
  const [kit, setKit] = useState<"daisyui" | "basecoat">("daisyui");
  const [states, setStates] = useState<{ name: string; color: string }[]>([]);
  const app = kit === "basecoat";
  const [chosenMode, setMode] = useState<ThemeMode>("light");
  const mode: ThemeMode = lightAndDark ? chosenMode : "light";
  // While the maker is in a gesture, the theme read back from the disk does not overwrite what is shown.
  const gesture = useRef(false);
  // The theme read back, and the website's palettes: when theme.css changes, and once an Undo of the tab's
  // own is done, since theme.css may come back to what the tab last read before it read the change.
  const reload = () => {
    void spaka.invoke("theme:get", mode).then((got) => {
      if (gesture.current) return;
      setValues(got.values);
      setFonts(got.fonts);
      setOwn(got.own);
      setLightAndDark(got.lightAndDark);
      setKit(got.kit);
      setStates(got.states);
    });
    void spaka.invoke("palettes:list").then(setLibrary);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when the theme or the mode changes.
  useEffect(() => {
    if (gesture.current || !theme) return;
    reload();
  }, [theme, mode]);
  // The preview shows the mode being set, and its own again once the tab is left (Q567).
  useEffect(() => {
    if (!lightAndDark) return;
    void spaka.invoke("theme:show-mode", mode);
    return () => void spaka.invoke("theme:show-mode", null);
  }, [lightAndDark, mode]);

  // A colour edited while one of this website's palettes is shown edits that palette too: Site's own
  // (Q114), or one the agent or the maker saved (Q570). Spaka's own never change.
  const matches = (colors: ThemeValues, v: ThemeValues) => {
    const set = COLORS.filter((c) => colors[c]);
    return set.length > 0 && set.every((c) => same(v[c], colors[c]));
  };
  type Target = { own: true } | { own: false; id: string } | undefined;
  const sitePaletteShown = (v: ThemeValues): Target => {
    if (own && matches(own, v)) return { own: true };
    const saved = library.find((p) => matches(p.colors, v));
    return saved ? { own: false, id: saved.id } : undefined;
  };
  const editing = useRef<Target>(undefined);
  // Where edited colours came from, to name their copy (Q570): the palette of Spaka's shown when the edit
  // began, none when they came from no tile; and the note when edited colours are replaced.
  const origin = useRef<string | undefined>(undefined);
  /** Before an edit: remember which of Spaka's palettes it starts from, if the colours are one of them. */
  const noteOrigin = (v: ThemeValues) => {
    if (sitePaletteShown(v)) return;
    const spakas = PALETTES.find((p) => matches(p.colors, v));
    if (spakas) origin.current = spakas.name;
  };
  const [replaced, setReplaced] = useState<{ name?: string; at: number }>();
  useEffect(() => {
    if (!replaced) return;
    const timer = setTimeout(() => setReplaced(undefined), UNDO_FOR);
    return () => clearTimeout(timer);
  }, [replaced]);
  // A palette of the website being renamed, and the one just deleted, which Undo puts back for 8 s (Q780).
  const [renaming, setRenaming] = useState<string>();
  const [deleted, setDeleted] = useState<DeletedPalette>();
  // While the agent works the tab is greyed, Undo too: the note waits, and its 8 s start again after.
  useEffect(() => {
    if (!deleted || working) return;
    const timer = setTimeout(() => setDeleted(undefined), UNDO_FOR);
    return () => clearTimeout(timer);
  }, [deleted, working]);
  // The agent starting ends a rename, the name as it was.
  useEffect(() => {
    if (working) setRenaming(undefined);
  }, [working]);
  // After a rename the focus goes back to the palette's ⋮, after a delete to the note's Undo (Q780): each
  // takes it as it is shown again.
  const [refocus, setRefocus] = useState<string>();
  const workingNow = useRef(working);
  workingNow.current = working;
  useEffect(() => {
    if (refocus) setRefocus(undefined);
  }, [refocus]);
  // Another website open now: the note of a palette deleted in the last one goes, and so does a rename.
  useEffect(() => {
    setDeleted((d) => (d && d.project !== project ? undefined : d));
    setRenaming(undefined);
  }, [project]);
  const renamePalette = (id: string, name: string) =>
    void spaka
      .invoke("palettes:rename", id, name)
      .then(() => spaka.invoke("palettes:list"))
      .then(setLibrary)
      .catch((e) => setError(messageOf(e)));
  const deletePalette = (id: string) =>
    void spaka
      .invoke("palettes:delete", id)
      .then((gone) => {
        setDeleted(gone);
        return spaka.invoke("palettes:list");
      })
      .then(setLibrary)
      .catch((e) => setError(messageOf(e)));
  const restorePalette = (gone: DeletedPalette) => {
    setDeleted(undefined);
    void spaka
      .invoke("palettes:restore", gone)
      .then(() => spaka.invoke("palettes:list"))
      .then(setLibrary)
      .catch((e) => setError(messageOf(e)));
  };
  const editTarget = (target: Target, next: ThemeValues) => {
    if (target?.own) setOwn((o) => ({ ...o, ...next }));
    else if (target)
      setLibrary((l) => l.map((p) => (p.id === target.id ? { ...p, colors: { ...p.colors, ...next } } : p)));
  };
  const show = (next: ThemeValues) => {
    if (!gesture.current) {
      editing.current = sitePaletteShown(values);
      noteOrigin(values);
    }
    gesture.current = true;
    setReplaced(undefined);
    setValues((v) => ({ ...v, ...next }));
    editTarget(editing.current, next);
    void spaka.invoke("theme:show", next, mode);
  };
  const apply = (next: ThemeValues, ownToo = false) => {
    gesture.current = false;
    setError(undefined);
    setValues((v) => ({ ...v, ...next }));
    if (ownToo) setOwn((o) => ({ ...o, ...next }));
    void spaka.invoke("theme:apply", next, ownToo, mode).catch((e) => setError(messageOf(e)));
  };
  const applyColor = (next: ThemeValues) => {
    if (!gesture.current) noteOrigin(values);
    const target = gesture.current ? editing.current : sitePaletteShown(values);
    setReplaced(undefined);
    editTarget(target, next);
    apply(next, !!target?.own);
    if (target && !target.own)
      void spaka
        .invoke("palettes:update", target.id, { ...colorsOf(values), ...next })
        .catch((e) => setError(messageOf(e)));
  };

  if (!theme) return <p className="px-4 py-3 text-xs text-muted-foreground">{t.theme.noProject}</p>;
  const radius = Number.parseFloat(values["--theme-radius"] ?? "0.75") || 0;
  // The tile the colours are now, if any: none after an edit of one of Spaka's palettes (Q570).
  const tiles: Tile[] = [
    ...(own ? [{ id: "own", name: t.theme.own, colors: own }] : []),
    ...library.map((p) => ({ ...p, id: `saved-${p.id}` })),
    ...PALETTES,
  ];
  const shown = tiles.find((p) => matches(p.colors, values));
  const unsaved = !shown && COLORS.some((c) => values[c]);
  const colorRow = (name: keyof PaletteColors) => (
    <ColorRow
      key={name}
      name={name}
      value={values[name] ?? ""}
      warning={warningFor(name, values)}
      onShow={(v) => show({ [name]: v })}
      onApply={(v) => applyColor({ [name]: v })}
    />
  );
  const saveAsPalette = () =>
    void spaka
      .invoke("palettes:save", colorsOf(values), t.theme.editedName(origin.current))
      .then(() => spaka.invoke("palettes:list"))
      .then(setLibrary)
      .catch((e) => setError(messageOf(e)));
  const tile = (p: Tile) => {
    const set = COLORS.filter((c) => p.colors[c]);
    const current = set.every((c) => same(values[c], p.colors[c]));
    const tileLook = "overflow-hidden rounded-md border text-left text-[11px]";
    // An app's tile: its accent first and wider, then its alternate ground and its text (Q716).
    const strip = (
      <div className="flex h-8" style={{ background: p.colors["--theme-color-surface"] }}>
        {(app
          ? (["--theme-color-primary", "--theme-color-surface-alt", "--theme-color-text"] as const)
          : ([
              "--theme-color-primary",
              "--theme-color-secondary",
              "--theme-color-accent",
              "--theme-color-neutral",
            ] as const)
        ).map((c) => (
          <span
            key={c}
            className={cn("m-1 rounded-sm", app && c === "--theme-color-primary" ? "flex-[2]" : "flex-1")}
            style={{ background: p.colors[c] }}
          />
        ))}
      </div>
    );
    const moon = p.dark && (
      <Moon className="size-2.5 shrink-0 text-muted-foreground" aria-label={t.theme.darkPalette} />
    );
    // Renamed in place (Q780, as Q397): Enter or a click elsewhere keeps the name, Escape leaves it.
    if (p.saved && renaming === p.saved) {
      const id = p.saved;
      return (
        <div key={p.id} data-testid={`palette-${p.id}`} className={cn(tileLook, current && "ring-2 ring-primary")}>
          {strip}
          <div className="flex items-center gap-1 px-1 py-0.5">
            {moon}
            <RenameField
              name={p.name}
              label={t.theme.paletteName}
              testid="palette-rename"
              className="h-5 px-1 text-[11px]"
              onDone={(name, byKey) => {
                setRenaming(undefined);
                // Back to the ⋮ after Enter or Escape only: a click elsewhere keeps the focus where it went.
                if (byKey) setRefocus(id);
                // The agent starting greys the field, which may lose its focus then: the name stays as it was.
                if (workingNow.current) return;
                if (name?.trim() && name.trim() !== p.name) renamePalette(id, name);
              }}
            />
          </div>
        </div>
      );
    }
    return (
      <div key={p.id} className="group/tile relative">
        <Tip text={p.tip ?? t.theme.paletteTip}>
          <button
            type="button"
            data-testid={`palette-${p.id}`}
            aria-pressed={current}
            onClick={() => {
              // Edited colours not saved are replaced: a note brings them back (Q570, as Q137).
              if (unsaved) setReplaced({ ...(origin.current ? { name: origin.current } : {}), at: Date.now() });
              origin.current = undefined;
              apply(Object.fromEntries(set.map((c) => [c, p.colors[c]!])));
            }}
            className={cn(
              tileLook,
              "w-full disabled:opacity-50",
              current ? "ring-2 ring-primary" : "hover:border-foreground/40",
            )}
          >
            {strip}
            <div className={cn("flex items-center gap-1 px-1.5 py-1", p.saved && "pr-5")}>
              {moon}
              <span className="truncate">{p.name}</span>
            </div>
          </button>
        </Tip>
        {/* The website's own palettes: a "⋮" at the end of the name, on hover, to rename or delete (Q780). */}
        {p.saved && (
          <PaletteMenu
            id={p.saved}
            current={current}
            working={working}
            focus={refocus === p.saved}
            onRename={(id) => {
              setRefocus(undefined);
              setRenaming(id);
            }}
            onDelete={deletePalette}
          />
        )}
      </div>
    );
  };
  const grid = (tiles: Tile[]) => <div className="grid grid-cols-3 gap-2">{tiles.map(tile)}</div>;
  // With Light & dark, the palettes of the mode being set; with one mode, all of them (Q566).
  const forMode = (dark?: boolean) => !lightAndDark || !!dark === (mode === "dark");
  const saved = library.filter((p) => forMode(p.dark));
  const ready = PALETTES.filter((p) => forMode(p.dark));

  return (
    <fieldset data-testid="theme" disabled={working} className="min-w-0 flex-1 space-y-6 overflow-y-auto px-4 py-3">
      {working && <p className="text-xs text-muted-foreground">{t.theme.busy}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}

      {/* The mode, at the head in both states (Q564, Q565, Q567): a site with one mode turns to Light & dark
          through the agent; a site with Light & dark chooses the mode being set, and goes back to one mode
          through the conversation, since the site's switch or menu goes too. */}
      <Group title={t.theme.modes}>
        {lightAndDark ? (
          <>
            <fieldset
              aria-label={t.theme.modeShown}
              data-testid="mode"
              className="flex rounded-md border p-0.5 text-xs"
            >
              {(["light", "dark"] as const).map((m) => (
                <Tip key={m} text={t.theme.modeTip(m)}>
                  <button
                    type="button"
                    data-testid={`mode-${m}`}
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-sm px-1.5 py-1 disabled:opacity-50",
                      mode === m ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    {m === "light" ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
                    {m === "light" ? t.theme.modeLight : t.theme.modeDark}
                  </button>
                </Tip>
              ))}
            </fieldset>
            <p data-testid="modes-back" className="text-[11px] text-muted-foreground">
              {t.theme.modesBack}
            </p>
          </>
        ) : (
          <>
            <p data-testid="one-mode" className="text-[11px] text-muted-foreground">
              {t.theme.oneMode}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => onAskAgent(t.theme.askBothMessage)}
              tip={t.theme.askBothTip}
              data-testid="ask-both"
            >
              <SunMoon /> {t.theme.askBoth}
            </Button>
            <p className="text-[11px] text-muted-foreground">{t.theme.askBothText}</p>
          </>
        )}
      </Group>

      <Group title={t.theme.palettes}>
        {(own || saved.length > 0) && (
          <>
            <SubTitle>{t.theme.sitePalettes}</SubTitle>
            <div data-testid="site-palettes">
              {grid([
                ...(own ? [{ id: "own", name: t.theme.own, tip: t.theme.ownTip, colors: own }] : []),
                ...saved.map((p) => ({ ...p, id: `saved-${p.id}`, saved: p.id })),
              ])}
            </div>
            <SubTitle>{t.theme.spakas}</SubTitle>
          </>
        )}
        {grid(ready)}
        {deleted && (
          <div
            key={`${deleted.project}/${deleted.palette.id}`}
            data-testid="palette-deleted"
            className="flex items-center gap-2 rounded-md bg-foreground py-1 pr-1 pl-2.5 text-xs text-background"
          >
            <span className="min-w-0 flex-1 truncate">{t.theme.paletteDeleted(deleted.palette.name)}</span>
            <Tip text={t.theme.undoDeletedTip}>
              <button
                type="button"
                data-testid="palette-deleted-undo"
                // biome-ignore lint/a11y/noAutofocus: the focus the deleted palette had comes here, for the keyboard.
                autoFocus
                onClick={() => restorePalette(deleted)}
                className="rounded px-1.5 py-0.5 font-medium hover:bg-background/20"
              >
                {t.preview.undo}
              </button>
            </Tip>
          </div>
        )}
        {replaced && (
          <div
            data-testid="colors-replaced"
            className="flex items-center gap-2 rounded-md bg-foreground py-1 pr-1 pl-2.5 text-xs text-background"
          >
            <span className="flex-1">{t.theme.changesReplaced(replaced.name)}</span>
            <Tip text={t.theme.undoReplacedTip}>
              <button
                type="button"
                data-testid="colors-replaced-undo"
                onClick={() => {
                  // The colours come back, and so does where they came from.
                  origin.current = replaced.name;
                  setReplaced(undefined);
                  void spaka.invoke("history:undo").then(reload);
                }}
                className="rounded px-1.5 py-0.5 font-medium hover:bg-background/20"
              >
                {t.preview.undo}
              </button>
            </Tip>
          </div>
        )}
        {lightAndDark ? (
          <Button
            variant="outline"
            size="sm"
            className="mt-2 w-full"
            onClick={() => onAskAgent(t.theme.askModeMessage(mode))}
            tip={mode === "dark" ? t.theme.askDarkTip : t.theme.askLightTip}
            data-testid="ask-mode"
          >
            {mode === "dark" ? <Moon /> : <Sun />} {mode === "dark" ? t.theme.askDark : t.theme.askLight}
          </Button>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                className={ASK}
                onClick={() => onAskAgent(t.theme.askLightMessage)}
                tip={t.theme.askLightTip}
                data-testid="ask-light"
              >
                <Sun /> {t.theme.askLight}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={ASK}
                onClick={() => onAskAgent(t.theme.askDarkMessage)}
                tip={t.theme.askDarkTip}
                data-testid="ask-dark"
              >
                <Moon /> {t.theme.askDark}
              </Button>
            </div>
          </>
        )}
      </Group>

      <Group
        title={t.theme.colors}
        action={
          unsaved && (
            <Button
              variant="ghost"
              size="sm"
              className="-my-1 h-6 gap-1 px-1.5 text-[11px] normal-case tracking-normal"
              onClick={saveAsPalette}
              tip={t.theme.savePaletteTip}
              data-testid="save-palette"
            >
              <BookmarkPlus className="size-3.5 text-primary" /> {t.theme.savePalette}
            </Button>
          )
        }
      >
        {app ? (
          <>
            <SubTitle>{t.theme.grounds}</SubTitle>
            <div className="space-y-1.5">{APP_GROUNDS.map(colorRow)}</div>
            <SubTitle>{t.theme.accent}</SubTitle>
            <div className="space-y-1.5">{APP_ACCENT.map(colorRow)}</div>
          </>
        ) : (
          <div className="space-y-1.5">{COLORS.map(colorRow)}</div>
        )}
      </Group>

      {app && (
        // The states, shown and not set: made from the background, they read on it in either mode (Q716, Q225).
        <Group title={t.theme.states}>
          <div
            data-testid="theme-states"
            className="flex flex-wrap gap-x-3 gap-y-1 text-xs"
            style={{ "--theme-color-surface": values["--theme-color-surface"] } as React.CSSProperties}
          >
            {states.map((s) => (
              <span key={s.name} data-name={s.name} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: s.color }} />
                {t.theme.stateNames[s.name] ?? s.name}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">{t.theme.statesNote}</p>
        </Group>
      )}

      {lightAndDark && (
        <div
          data-testid="both-modes"
          className="flex items-center gap-2 text-[11px] text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
        >
          {t.theme.bothModes}
        </div>
      )}

      <Group title={t.theme.shape}>
        <div className="flex items-center gap-3 text-xs">
          <span className="w-24 shrink-0">{t.theme.radius}</span>
          <Gesture
            render={(ref) => (
              <input
                ref={ref}
                type="range"
                min={0}
                max={2}
                step={0.125}
                value={radius}
                data-testid="radius"
                aria-label={t.theme.radius}
                onChange={(e) => show({ "--theme-radius": `${e.target.value}rem` })}
                className="min-w-0 flex-1"
              />
            )}
            onEnd={(el) => apply({ "--theme-radius": `${(el as HTMLInputElement).value}rem` })}
          />
          <span className="w-16 shrink-0 text-right tabular-nums text-muted-foreground">{radius}rem</span>
        </div>
        {STYLES.map((style) => {
          const strings = t.theme.styles[style.id];
          const current = style.read(values[style.variable]);
          return (
            <div key={style.id} className="flex items-center gap-3 text-xs">
              <Tip text={strings.title}>
                <span className="w-24 shrink-0">{strings.label}</span>
              </Tip>
              <fieldset
                aria-label={strings.label}
                data-testid={`style-${style.id}`}
                className="flex flex-1 rounded-md border p-0.5"
              >
                {Object.entries(style.options).map(([option, value]) => (
                  <Tip key={option} text={strings.title}>
                    <button
                      type="button"
                      data-testid={`style-${style.id}-${option}`}
                      aria-pressed={current === option}
                      onClick={() => current !== option && apply({ [style.variable]: value })}
                      className={cn(
                        "flex-1 rounded-sm px-1.5 py-1 disabled:opacity-50",
                        current === option ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                      )}
                    >
                      {(strings.options as Record<string, string>)[option]}
                    </button>
                  </Tip>
                ))}
              </fieldset>
            </div>
          );
        })}
      </Group>

      <Group title={t.theme.fonts}>
        {(["--theme-font-heading", "--theme-font-body"] as const).map((name) => (
          <div key={name} className="flex items-center gap-3 text-xs">
            <span className="w-24 shrink-0">{name.endsWith("heading") ? t.theme.heading : t.theme.body}</span>
            <NativeSelect
              data-testid={`font-${name.endsWith("heading") ? "heading" : "body"}`}
              aria-label={name.endsWith("heading") ? t.theme.heading : t.theme.body}
              size="sm"
              className="text-xs"
              wrapperClassName="min-w-0 flex-1"
              value={fonts.find((f) => same(f.stack, values[name]))?.id ?? ""}
              onChange={(e) => {
                const font = fonts.find((f) => f.id === e.target.value);
                if (font) apply({ [name]: font.stack });
              }}
            >
              {!fonts.some((f) => same(f.stack, values[name])) && <option value="">{values[name] || "—"}</option>}
              <optgroup label={t.theme.system}>
                {fonts
                  .filter((f) => !f.shipped)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label={t.theme.shipped}>
                {fonts
                  .filter((f) => f.shipped)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </optgroup>
            </NativeSelect>
          </div>
        ))}
      </Group>
    </fieldset>
  );
}

/** A length in rem, from rem or px; none for another notation. */
function rem(value: string | undefined): number | undefined {
  const m = /^\s*(-?[\d.]+)\s*(rem|px)?\s*$/.exec(value ?? "");
  if (!m) return undefined;
  return m[2] === "px" ? Number.parseFloat(m[1]!) / 16 : Number.parseFloat(m[1]!);
}

/**
 * The style values (Q226), each with its choices and how a value in
 * theme.css reads as one of them; absent, as a site looked before them.
 * A value the agent wrote that is none of them selects no choice.
 */
const STYLES = [
  {
    id: "buttons",
    variable: "--theme-radius-field",
    options: { square: "0rem", rest: "calc(var(--theme-radius) * 0.5)", pill: "9999px" },
    read: (v?: string) => {
      if (!v || v.includes("--theme-radius")) return "rest";
      const n = rem(v);
      if (n === 0) return "square";
      if (n !== undefined && n >= 3) return "pill";
      return undefined;
    },
  },
  {
    id: "relief",
    variable: "--theme-depth",
    options: { flat: "0", raised: "1" },
    read: (v?: string) => (v && Number.parseFloat(v) === 0 ? "flat" : "raised"),
  },
  {
    id: "density",
    variable: "--theme-size",
    options: { compact: "0.21875rem", normal: "0.25rem", spacious: "0.28125rem" },
    read: (v?: string) => {
      const n = v ? rem(v) : 0.25;
      if (n === undefined) return undefined;
      return n < 0.24 ? "compact" : n > 0.26 ? "spacious" : "normal";
    },
  },
  {
    id: "borders",
    variable: "--theme-border",
    options: { fine: "1px", bold: "2px" },
    read: (v?: string) => {
      const n = v ? rem(v) : 1 / 16;
      if (n === undefined) return undefined;
      return n * 16 >= 1.5 ? "bold" : "fine";
    },
  },
] as const satisfies readonly {
  id: keyof typeof t.theme.styles;
  variable: string;
  options: Record<string, string>;
  read: (value?: string) => string | undefined;
}[];

/** An ask button beside another: its label may take two lines in a narrow panel. */
const ASK = "h-auto min-h-8 whitespace-normal py-1.5 text-xs leading-tight";

/** A palette's colours among theme values. */
function colorsOf(values: ThemeValues): ThemeValues {
  return Object.fromEntries(COLORS.filter((c) => values[c]).map((c) => [c, values[c]!]));
}

/** A part of a group: this website's palettes, Spaka's. */
/** The "⋮" at the end of a website palette's name (Q780): rename it, or delete it unless it is the one in use. */
function PaletteMenu({
  id,
  current,
  working,
  focus,
  onRename,
  onDelete,
}: {
  id: string;
  current: boolean;
  /** While the agent works: a menu opened just before does nothing either (its items are not the fieldset's). */
  working: boolean;
  /** Takes the focus as it is shown, back from a rename. */
  focus: boolean;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          tip={t.theme.paletteMore}
          data-testid={`palette-more-${id}`}
          // The focus the name's field had comes back here, for the keyboard.
          autoFocus={focus}
          className="absolute right-0.5 bottom-0.5 size-5 rounded-sm text-muted-foreground opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [&_svg]:size-3"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      {/* The field takes the focus once Rename is chosen: the menu does not give it back to its button. */}
      <DropdownMenuContent align="end" onCloseAutoFocus={(event) => event.preventDefault()}>
        <DropdownMenuItem data-testid="palette-rename-item" disabled={working} onClick={() => onRename(id)}>
          {t.theme.renamePalette}
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="palette-delete-item" disabled={current || working} onClick={() => onDelete(id)}>
          <span className="flex flex-col">
            {t.theme.deletePalette}
            {current && <span className="text-[11px] text-muted-foreground">{t.theme.paletteInUse}</span>}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SubTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="pt-1 text-[11px] text-muted-foreground">{children}</h3>;
}

function Group({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** An element whose native "change" event ends a gesture (React's onChange fires on every move). */
function Gesture({
  render,
  onEnd,
}: {
  render: (ref: (el: HTMLElement | null) => void) => React.ReactNode;
  onEnd: (el: HTMLElement) => void;
}) {
  const end = useRef(onEnd);
  end.current = onEnd;
  const attached = useRef<HTMLElement | null>(null);
  const listener = useRef((e: Event) => end.current(e.target as HTMLElement));
  return render((el) => {
    attached.current?.removeEventListener("change", listener.current);
    attached.current = el;
    el?.addEventListener("change", listener.current);
  });
}

function ColorRow({
  name,
  value,
  warning,
  onShow,
  onApply,
}: {
  name: string;
  value: string;
  warning?: string;
  onShow: (value: string) => void;
  onApply: (value: string) => void;
}) {
  const hex = toHex(value);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    if (text.trim() && text.trim() !== value) onApply(text.trim());
  };
  return (
    <div data-testid="theme-color" data-name={name}>
      <div className="flex items-center gap-2 text-xs">
        <Gesture
          render={(ref) => (
            <input
              ref={ref}
              type="color"
              value={hex ?? "#000000"}
              disabled={!hex}
              aria-label={t.theme.names[name]}
              onChange={(e) => onShow(e.target.value)}
              className="h-6 w-8 shrink-0 cursor-pointer rounded border bg-transparent p-0"
            />
          )}
          onEnd={(el) => onApply((el as HTMLInputElement).value)}
        />
        <span className="flex-1 truncate">{t.theme.names[name]}</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          spellCheck={false}
          className="h-6 w-40 shrink-0 rounded border bg-background px-1.5 font-mono text-[11px]"
        />
      </div>
      {warning && (
        <p data-testid="contrast-warning" className="mt-0.5 flex items-center gap-1 pl-10 text-[11px] text-warning">
          <AlertTriangle className="size-3" /> {warning}
        </p>
      )}
    </div>
  );
}

/** A warning under a text colour that reads poorly on its background (below WCAG's 4.5:1). */
function warningFor(name: string, values: ThemeValues): string | undefined {
  const pair = READ_TOGETHER.filter(([, text]) => text === name);
  for (const [bg, text] of pair) {
    const a = toHex(values[bg] ?? "");
    const b = toHex(values[text] ?? "");
    if (!a || !b) continue;
    const ratio = contrast(a, b);
    if (ratio < 4.5) return t.theme.hardToRead(ratio.toFixed(1));
  }
  return undefined;
}

function toHex(value: string): string | undefined {
  const c = parseColor(value);
  if (!c) return undefined;
  return `#${c
    .slice(0, 3)
    .map((n) => Math.round(n).toString(16).padStart(2, "0"))
    .join("")}`;
}

function same(a: string | undefined, b: string | undefined): boolean {
  return !!a && !!b && a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();
}
