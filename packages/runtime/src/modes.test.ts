import { expect, test } from "vitest";
import { MODE_JS } from "./modes.ts";

type Listener = (event: { target: unknown }) => void;

/** An element with attributes, and closest/matches by the one selector the script asks. */
class El {
  attrs = new Map<string, string>();
  value = "";
  constructor(
    readonly tag: string,
    attrs: Record<string, string> = {},
  ) {
    for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  matches(selector: string) {
    if (selector === "select[data-spaka-mode]") return this.tag === "select" && this.attrs.has("data-spaka-mode");
    if (selector === "[data-spaka-mode-set]") return this.attrs.has("data-spaka-mode-set");
    return false;
  }
  closest(selector: string) {
    return this.matches(selector) ? this : null;
  }
}

/** A page: its <html>, its controls, whether its theme has two modes, the device's mode, the visitor's storage. */
function page({ two = true, dark = false, stored }: { two?: boolean; dark?: boolean; stored?: string } = {}) {
  const root = new El("html");
  const controls: El[] = [];
  const listeners = new Map<string, Listener[]>();
  const mediaListeners: (() => void)[] = [];
  const storage = new Map<string, string>(stored ? [["spaka-mode", stored]] : []);
  const media = {
    matches: dark,
    addEventListener: (_: string, fn: () => void) => mediaListeners.push(fn),
  };
  const document = {
    documentElement: root,
    addEventListener: (type: string, fn: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    querySelectorAll: (selector: string) => controls.filter((el) => el.matches(selector)),
  };
  const window: Record<string, unknown> = { matchMedia: () => media };
  const localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  };
  const getComputedStyle = () => ({ getPropertyValue: () => (two ? " 2" : "") });
  new Function("document", "window", "localStorage", "getComputedStyle", MODE_JS)(
    document,
    window,
    localStorage,
    getComputedStyle,
  );
  const fire = (type: string, target: unknown) => {
    for (const fn of listeners.get(type) ?? []) fn({ target });
  };
  return {
    root,
    storage,
    window,
    add: (el: El) => {
      controls.push(el);
      fire("DOMContentLoaded", document);
      return el;
    },
    click: (el: El) => fire("click", el),
    change: (el: El, value: string) => {
      el.value = value;
      fire("change", el);
    },
    deviceTurns: (toDark: boolean) => {
      media.matches = toDark;
      for (const fn of mediaListeners) fn();
    },
    get mode() {
      return root.getAttribute("data-spaka-mode");
    },
    get shown() {
      return root.getAttribute("data-spaka-mode-shown");
    },
  };
}

test("with no choice made, a site with Light & dark shows the device's mode, and follows it", () => {
  const p = page({ dark: true });
  expect(p.mode).toBeNull();
  expect(p.shown).toBe("dark");
  p.deviceTurns(false);
  expect(p.shown).toBe("light");
});

test("a visitor's kept choice is applied at once, before the page is drawn", () => {
  const p = page({ dark: true, stored: "light" });
  expect(p.mode).toBe("light");
  expect(p.shown).toBe("light");
});

test("a site with one mode gets no attribute, whatever is kept", () => {
  const p = page({ two: false, dark: true, stored: "dark" });
  expect(p.mode).toBeNull();
  expect(p.shown).toBeNull();
});

test("a switch toggles the mode shown and keeps the choice", () => {
  const p = page();
  const toggle = p.add(new El("button", { "data-spaka-mode-set": "toggle" }));
  p.click(toggle);
  expect(p.mode).toBe("dark");
  expect(p.storage.get("spaka-mode")).toBe("dark");
  p.click(toggle);
  expect(p.mode).toBe("light");
  expect(toggle.getAttribute("aria-pressed")).toBeNull();
});

test("light, dark and device buttons say which is chosen; device forgets the choice", () => {
  const p = page({ stored: "dark" });
  const [light, dark, device] = ["light", "dark", "device"].map((m) =>
    p.add(new El("button", { "data-spaka-mode-set": m })),
  );
  expect(dark!.getAttribute("aria-pressed")).toBe("true");
  expect(light!.getAttribute("aria-pressed")).toBe("false");
  p.click(device!);
  expect(p.mode).toBeNull();
  expect(p.storage.has("spaka-mode")).toBe(false);
  expect(device!.getAttribute("aria-pressed")).toBe("true");
});

test("a menu shows the choice and sets it", () => {
  const p = page({ stored: "light" });
  const select = p.add(new El("select", { "data-spaka-mode": "" }));
  expect(select.value).toBe("light");
  p.change(select, "dark");
  expect(p.mode).toBe("dark");
  p.change(select, "device");
  expect(p.mode).toBeNull();
  expect(select.value).toBe("device");
});

test("the preview shows a mode without keeping it, then gives the page its own back", () => {
  const p = page({ stored: "light" });
  const mode = p.window.__spakaMode as { show: (m?: string) => void };
  mode.show("dark");
  expect(p.shown).toBe("dark");
  expect(p.storage.get("spaka-mode")).toBe("light");
  mode.show(undefined);
  expect(p.shown).toBe("light");
});
