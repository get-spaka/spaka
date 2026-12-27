import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { AppSettingsStore, DEFAULT_SETTINGS, settingsFrom } from "./app-settings";

let dir: string | undefined;
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

test("by default: medium text, short replies, a discreet conversation, a notification", () => {
  expect(DEFAULT_SETTINGS).toMatchObject({
    textSize: "medium",
    replyStyle: "short",
    outputStyle: "discreet",
    notifyDone: true,
  });
});

test("each value is checked; a wrong or missing one is its default", () => {
  expect(settingsFrom(undefined)).toEqual(DEFAULT_SETTINGS);
  expect(
    settingsFrom({
      newModel: "",
      newEffort: "huge",
      statistics: "no",
      textSize: "huge",
      replyStyle: "rude",
      outputStyle: 2,
      notifyDone: "yes",
      appearance: "dim",
      tourSeen: "no",
      welcomeSeen: 1,
      claudeSignedInAt: "today",
      projectOrder: "size",
      namingModel: "",
      imageModel: "",
      accountOrder: "antigravity",
    }),
  ).toEqual(DEFAULT_SETTINGS);
  const chosen = {
    newModel: "claude-opus-5-5",
    newEffort: "high",
    statistics: false,
    appearance: "dark",
    textSize: "large",
    replyStyle: "teaching",
    outputStyle: "detailed",
    notifyDone: false,
    tourSeen: true,
    welcomeSeen: true,
    claudeSignedInAt: 1_800_000_000_000,
    projectOrder: "name",
    namingModel: "gemini/gemini-3.8-flash",
    imageModel: "openai/gpt-image-2",
    accountOrder: ["antigravity", "claude"],
  };
  expect(settingsFrom(chosen)).toEqual(chosen);
  // The order of the accounts (Q802): each named once.
  expect(settingsFrom({ accountOrder: ["chatgpt", "chatgpt"] }).accountOrder).toEqual(["chatgpt"]);
  // An account of a later version is left out, the others kept.
  expect(settingsFrom({ accountOrder: ["later", "openai"] }).accountOrder).toEqual(["openai"]);
  // A naming model taken off the list gives way to the latest of its family (Q399, Q407).
  expect(settingsFrom({ namingModel: "claude-haiku-4-2" }).namingModel).toBe("claude-haiku-5-5");
});

test("the settings are kept in their file, and an unreadable file gives the defaults", () => {
  dir = mkdtempSync(join(tmpdir(), "spaka-settings-"));
  const file = join(dir, "settings.json");
  writeFileSync(file, "{ not json");
  const store = new AppSettingsStore(file);
  expect(store.get()).toEqual(DEFAULT_SETTINGS);
  expect(store.set({ statistics: false }).statistics).toBe(false);
  expect(JSON.parse(readFileSync(file, "utf8")).statistics).toBe(false);
  expect(new AppSettingsStore(file).get()).toMatchObject({ statistics: false, newEffort: DEFAULT_SETTINGS.newEffort });
});

test("the file holds only the settings chosen: the others follow the defaults of the version running", () => {
  dir = mkdtempSync(join(tmpdir(), "spaka-settings-"));
  const file = join(dir, "settings.json");
  const store = new AppSettingsStore(file);
  store.set({ textSize: "large" });
  store.set({ newModel: "claude-sonnet-5-5" });
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ textSize: "large", newModel: "claude-sonnet-5-5" });
  // A value that is not one is left out of the file too.
  writeFileSync(file, JSON.stringify({ statistics: false, newEffort: "huge" }));
  const again = new AppSettingsStore(file);
  expect(again.get()).toEqual({ ...DEFAULT_SETTINGS, statistics: false });
  again.set({ notifyDone: false });
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ statistics: false, notifyDone: false });
});

test("the first start with the tour: seen if a website already exists, and kept once settled (Q340)", () => {
  dir = mkdtempSync(join(tmpdir(), "spaka-settings-"));
  const file = join(dir, "settings.json");
  // A new maker: no settings yet, no website.
  new AppSettingsStore(file).settleTour(false);
  expect(JSON.parse(readFileSync(file, "utf8")).tourSeen).toBe(false);
  // Settled: a website made since does not change it.
  const store = new AppSettingsStore(file);
  store.settleTour(true);
  expect(store.get().tourSeen).toBe(false);
  // A maker of an earlier version, with settings and websites already.
  writeFileSync(file, JSON.stringify({ statistics: false }));
  const earlier = new AppSettingsStore(file);
  earlier.settleTour(true);
  expect(earlier.get()).toMatchObject({ tourSeen: true, statistics: false });
});

test("the first start with the welcome screen: passed if a website already exists, and kept once settled (Q771)", () => {
  dir = mkdtempSync(join(tmpdir(), "spaka-settings-"));
  const file = join(dir, "settings.json");
  // A new maker: the welcome screen shows.
  new AppSettingsStore(file).settleWelcome(false);
  expect(JSON.parse(readFileSync(file, "utf8")).welcomeSeen).toBe(false);
  // Settled: a website made since does not change it.
  const store = new AppSettingsStore(file);
  store.settleWelcome(true);
  expect(store.get().welcomeSeen).toBe(false);
  // A maker of an earlier version, with websites already: never shown.
  writeFileSync(file, JSON.stringify({ tourSeen: true }));
  const earlier = new AppSettingsStore(file);
  earlier.settleWelcome(true);
  expect(earlier.get()).toMatchObject({ welcomeSeen: true, tourSeen: true });
});

test("a model for new websites taken off the list gives way to the latest of its family (Q399)", () => {
  expect(settingsFrom({ newModel: "claude-opus-4-8" }).newModel).toBe("claude-opus-5-5");
  expect(settingsFrom({ newModel: "claude-sonnet-5" }).newModel).toBe("claude-sonnet-5");
});
