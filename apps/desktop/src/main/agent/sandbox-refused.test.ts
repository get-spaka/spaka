import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { SandboxState } from "../../shared/ipc";
import { linuxConfine, linuxSandbox, SandboxRefused, sandboxCause } from "./linux-sandbox";

// Where Spaka's sandbox does not start (Q816, Q819): what the interface hears,
// and what a confined program is refused with. Runs on every system, with a
// sandbox whose files are missing, the one failure that needs no Linux.
describe("a sandbox that does not start", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "sandbox-refused-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test("its cause, read from what it said, names the repair", () => {
    expect(sandboxCause("bwrap: setting up uid map: Permission denied")).toBe("apparmor");
    expect(
      sandboxCause(
        "bwrap: No permissions to creating new namespace, likely because the kernel does not allow non-privileged user namespaces.",
      ),
    ).toBe("namespaces");
    expect(sandboxCause("Spaka's sandbox is missing from the app")).toBe("missing");
    expect(sandboxCause("a confined program reaches the other folders")).toBe("other");
  });

  test("the interface hears each check, and a program is refused with why, never started unconfined", async () => {
    const heard: SandboxState[] = [];
    const confine = linuxConfine(linuxSandbox(join(dir, "nowhere")), {
      hidden: () => [],
      checkDir: dir,
      node: { executable: process.execPath, readable: [] },
      onState: (state) => heard.push(state),
    });
    const refusal = await confine("/bin/sh", ["-c", "true"]).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(refusal).toBeInstanceOf(SandboxRefused);
    expect((refusal as Error).message).toBe(
      "Spaka's sandbox doesn't work on this computer, so it runs neither the agent nor server code: Spaka's sandbox is missing from the app",
    );
    expect(heard).toEqual([
      { state: "checking" },
      { state: "failed", cause: "missing", words: "Spaka's sandbox is missing from the app" },
    ]);
    // Check again: tried anew, not kept from the last time.
    await confine.check().catch(() => {});
    expect(heard).toHaveLength(4);
  });

  test("one check at a time: a second asked meanwhile waits for the first, so none ends out of order", async () => {
    const heard: string[] = [];
    const confine = linuxConfine(linuxSandbox(join(dir, "nowhere")), {
      hidden: () => [],
      checkDir: dir,
      node: { executable: process.execPath, readable: [] },
      onState: (state) => heard.push(state.state),
    });
    const first = confine.check();
    expect(confine.check()).toBe(first);
    await Promise.allSettled([first, confine("/bin/sh", [])]);
    expect(heard).toEqual(["checking", "failed"]);
    // Check again during a program's check: that one ends, then another runs, after the maker's repair.
    heard.length = 0;
    const program = confine.check();
    await confine.check(true).catch(() => {});
    await program.catch(() => {});
    expect(heard).toEqual(["checking", "failed", "checking", "failed"]);
  });
});
