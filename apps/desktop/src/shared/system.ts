// The system the app runs on, for what the interface names after it: the
// file manager, the system's own name, the shortcuts' modifiers.

export type System = "mac" | "linux" | "windows";

/**
 * The system, in the main process from Node's platform, in the interface from
 * its browser's agent: macOS by its own name, so that Linux, where Electron's
 * shortcuts take Ctrl, isn't taken for it.
 */
export function systemOf(platform: string | undefined, agent: string): System {
  if (platform) return platform === "darwin" ? "mac" : platform === "linux" ? "linux" : "windows";
  if (/Macintosh|Mac OS X/.test(agent)) return "mac";
  return /Linux|X11/.test(agent) && !/Android/.test(agent) ? "linux" : "windows";
}

/** The system's own name, and where it shows a folder's files: each Linux desktop has its own file manager. */
export function namesOf(system: System): { system: string; fileManager: string } {
  if (system === "mac") return { system: "macOS", fileManager: "Finder" };
  // On Linux the appearance followed is the desktop's (GNOME, KDE…).
  if (system === "linux") return { system: "your desktop", fileManager: "the file manager" };
  return { system: "Windows", fileManager: "File Explorer" };
}

const SYSTEM = systemOf(
  typeof process !== "undefined" && typeof process.platform === "string" ? process.platform : undefined,
  globalThis.navigator?.userAgent ?? "",
);

/** Whether the app runs on macOS. */
export const IS_MAC = SYSTEM === "mac";

/** Whether the app runs on Linux. */
export const IS_LINUX = SYSTEM === "linux";

/** The system's own name. */
export const SYSTEM_NAME = namesOf(SYSTEM).system;

/** Where the system shows a folder's files. */
export const FILE_MANAGER = namesOf(SYSTEM).fileManager;
