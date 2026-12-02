// Which system a visitor's browser runs on, for the download button (the
// plan's slice 3): a Mac with Apple silicon gets the .dmg, an Intel Mac is told
// honestly that Spaka doesn't run there yet, Windows gets the beta's installer,
// Linux and phones are told what exists.

export type System = "mac" | "mac-intel" | "windows" | "linux" | "phone" | "other";

/**
 * The system, from the user agent and, where the browser gives them (Chromium),
 * the client hints' platform and architecture. Safari and Firefox never say a
 * Mac's processor: those count as Apple silicon, the button's note naming it.
 */
export function systemOf(userAgent: string, hints?: { platform?: string; architecture?: string }): System {
  const platform = hints?.platform?.toLowerCase() ?? "";
  if (/android|iphone|ipad|ipod/i.test(userAgent) || platform === "android" || platform === "ios") return "phone";
  if (platform === "macos" || /mac os x|macintosh/i.test(userAgent)) {
    // An iPad asking for the desktop site says Macintosh, but has a touch screen: the caller says so.
    return hints?.architecture === "x86" ? "mac-intel" : "mac";
  }
  if (platform === "windows" || /windows/i.test(userAgent)) return "windows";
  if (platform === "linux" || platform === "chrome os" || /linux|cros/i.test(userAgent)) return "linux";
  return "other";
}
