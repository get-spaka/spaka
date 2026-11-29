// Light & dark (ADR 0017, Q564-Q569): a site whose theme.css has a dark block
// shows the visitor's device's mode, or the one they chose, which their
// browser keeps. This script, Spaka's own, runs first in the head, so the
// page never shows the other mode first.

/** The attribute of a visitor's choice on <html>: "light" or "dark", absent to follow the device. */
export const MODE_ATTRIBUTE = "data-spaka-mode";
/** The attribute of the mode shown on <html>, set only on a site with Light & dark; Tailwind's `dark:` reads it. */
export const SHOWN_ATTRIBUTE = "data-spaka-mode-shown";
/** Where a visitor's choice is kept, in their browser's localStorage. */
export const MODE_KEY = "spaka-mode";
/** themeStyle() sets it on a site with Light & dark, for this script to know. */
export const MODES_PROPERTY = "--spaka-modes";

/**
 * Tailwind's `dark:` variant, for what a site shows in one mode only (a
 * switch's sun or moon): it follows the mode shown, the visitor's choice
 * included, and never applies on a site with one mode.
 */
export const DARK_VARIANT = `@custom-variant dark (&:where([${SHOWN_ATTRIBUTE}="dark"], [${SHOWN_ATTRIBUTE}="dark"] *));`;

/**
 * The script. The controls the agent writes need no module of the site's own:
 * an element with data-spaka-mode-set="light", "dark", "device" or "toggle"
 * sets the choice when clicked (aria-pressed says which is chosen), and a
 * <select data-spaka-mode> with the options light, dark and device sets it
 * when changed. window.__spakaMode lets the preview show a mode without
 * keeping it (show), and look again once the theme changed (apply).
 */
export const MODE_JS = `(() => {
  const root = document.documentElement;
  const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const two = () => getComputedStyle(root).getPropertyValue("${MODES_PROPERTY}").trim() === "2";
  const valid = (mode) => (mode === "light" || mode === "dark" ? mode : null);
  const stored = () => {
    try { return valid(localStorage.getItem("${MODE_KEY}")); } catch { return null; }
  };
  let shownByPreview;
  const apply = () => {
    const chosen = shownByPreview !== undefined ? shownByPreview : stored();
    if (!two()) {
      root.removeAttribute("${MODE_ATTRIBUTE}");
      root.removeAttribute("${SHOWN_ATTRIBUTE}");
      return;
    }
    if (chosen) root.setAttribute("${MODE_ATTRIBUTE}", chosen);
    else root.removeAttribute("${MODE_ATTRIBUTE}");
    root.setAttribute("${SHOWN_ATTRIBUTE}", chosen || (media && media.matches ? "dark" : "light"));
    const choice = chosen || "device";
    for (const el of document.querySelectorAll("[data-spaka-mode-set]")) {
      const set = el.getAttribute("data-spaka-mode-set");
      if (set !== "toggle") el.setAttribute("aria-pressed", String(set === choice));
    }
    for (const select of document.querySelectorAll("select[data-spaka-mode]")) select.value = choice;
  };
  const choose = (mode) => {
    if (mode === "toggle") mode = root.getAttribute("${SHOWN_ATTRIBUTE}") === "dark" ? "light" : "dark";
    try {
      if (valid(mode)) localStorage.setItem("${MODE_KEY}", mode);
      else localStorage.removeItem("${MODE_KEY}");
    } catch {}
    apply();
  };
  document.addEventListener("click", (event) => {
    const el = event.target && event.target.closest ? event.target.closest("[data-spaka-mode-set]") : null;
    if (el) choose(el.getAttribute("data-spaka-mode-set"));
  });
  document.addEventListener("change", (event) => {
    const el = event.target;
    if (el && el.matches && el.matches("select[data-spaka-mode]")) choose(el.value);
  });
  if (media && media.addEventListener) media.addEventListener("change", apply);
  // Controls a fragment brings in show the choice too.
  document.addEventListener("htmx:after:process", apply);
  document.addEventListener("DOMContentLoaded", apply);
  window.__spakaMode = {
    apply,
    show(mode) { shownByPreview = mode === undefined ? undefined : valid(mode); apply(); },
  };
  apply();
})();`;

/** The script's element, inline so that it runs before the page is drawn. */
export function modeScript(attributes = ""): string {
  return `<script${attributes}>${MODE_JS}</script>`;
}
