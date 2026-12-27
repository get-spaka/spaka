// Spaka's updates on Linux (Q815): the system installs them, from Spaka's apt
// repository, also while Spaka runs. This one only looks whether the package
// installed is still the version running, for "Update ready" at the sidebar's
// foot (Q378), whose Restart opens the new version. It asks nothing of the
// network and installs nothing. The version is the one dpkg gives, once the
// package is whole: the app's own files change before that.
import { execFile, spawn } from "node:child_process";
import { statSync } from "node:fs";
import { promisify } from "node:util";
import type { Updater } from "./update";

/** Where the .deb puts the app: a Spaka run from elsewhere is not the package's, and dpkg says nothing of it. */
export const INSTALLED = "/opt/Spaka/spaka";
/** How often the installed version is looked at: dpkg is asked only when its list changed. */
export const LOOK_EVERY_MS = 60 * 1000;

const DPKG_STATUS = "/var/lib/dpkg/status";

/** The app's version from what dpkg-query says, 0.3.0-rc.1 for "ok installed 0.3.0~rc.1"; undefined midway through. */
export function installedVersion(answer: string): string | undefined {
  return /^ok installed (\S+)$/.exec(answer.trim())?.[1]?.replace("~", "-");
}

const askDpkg = async () =>
  // biome-ignore lint/suspicious/noTemplateCurlyInString: dpkg-query's own fields
  (await promisify(execFile)("dpkg-query", ["-W", "-f=${db:Status-Eflag} ${db:Status-Status} ${Version}", "spaka"]))
    .stdout;

/** When dpkg's list of packages last changed. */
const listChanged = () => statSync(DPKG_STATUS).mtimeMs;

export function systemUpdater(deps: {
  /** The version running. */
  version: string;
  /** Quits the app, then opens the installed one. */
  restart: () => void;
  ask?: () => Promise<string>;
  changed?: () => number;
}): Updater {
  const { version, restart, ask = askDpkg, changed = listChanged } = deps;
  let ready = (_info: { version: string }) => {};
  let failed = (_error: Error) => {};
  let seen: number | undefined;
  const updater: Updater = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    on(event: string, fn: (arg: never) => void) {
      if (event === "update-downloaded") ready = fn as typeof ready;
      if (event === "error") failed = fn as typeof failed;
      return updater;
    },
    async checkForUpdates() {
      let now: number | undefined;
      try {
        now = changed();
        if (now === seen) return;
        const installed = installedVersion(await ask());
        // Midway through: looked at again next time, whether or not the list's time moves.
        if (!installed) return;
        seen = now;
        if (installed !== version) ready({ version: installed });
      } catch (error) {
        // Told once: asked again when the list changes.
        seen = now;
        failed(error as Error);
      }
    },
    quitAndInstall: restart,
  };
  return updater;
}

/**
 * Opens the installed app once this one has ended. Not app.relaunch(), whose helper is this app's old program, with
 * the new version's files around it.
 */
export function openOnceEnded(program = INSTALLED, pid = process.pid) {
  const script = 'while kill -0 "$1" 2>/dev/null; do sleep 0.1; done; exec "$2"';
  spawn("/bin/sh", ["-c", script, "sh", String(pid), program], { detached: true, stdio: "ignore", cwd: "/" }).unref();
}
