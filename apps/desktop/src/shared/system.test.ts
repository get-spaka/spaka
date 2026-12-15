import { describe, expect, test } from "vitest";
import { namesOf, systemOf } from "./system";

const AGENTS = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Spaka/0.2.1 Chrome/142.0.0.0 Electron/45.2.3 Safari/537.36",
  linux:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Spaka/0.2.1 Chrome/142.0.0.0 Electron/45.2.3 Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Spaka/0.2.1 Chrome/142.0.0.0 Electron/45.2.3 Safari/537.36",
};

describe("the system the interface names", () => {
  test("from Node's platform in the main process", () => {
    expect(systemOf("darwin", "")).toBe("mac");
    expect(systemOf("linux", "")).toBe("linux");
    expect(systemOf("win32", "")).toBe("windows");
  });

  test("from the browser's agent in the interface, Linux no longer taken for Windows", () => {
    expect(systemOf(undefined, AGENTS.mac)).toBe("mac");
    expect(systemOf(undefined, AGENTS.linux)).toBe("linux");
    expect(systemOf(undefined, AGENTS.windows)).toBe("windows");
  });

  test("Linux is called by its desktop, and its file manager by what it is", () => {
    expect(namesOf("linux")).toEqual({ system: "your desktop", fileManager: "the file manager" });
    expect(namesOf("mac")).toEqual({ system: "macOS", fileManager: "Finder" });
    expect(namesOf("windows")).toEqual({ system: "Windows", fileManager: "File Explorer" });
  });
});
