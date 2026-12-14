// The shell of Spaka's own harness (Q278): on macOS each command runs bash
// under a sandbox-exec profile of Spaka's own, which lets it write in the
// project and the temporary folders only, and read the project, the system
// and Spaka's own Node, not the maker's other files: the same confinement as
// the official binary's sandbox gives Claude (confinement.ts). On Windows it
// runs Windows PowerShell under Spaka's restricted token, the same as Claude's
// PowerShell tool there (ADR 0019, Q606). On Linux it runs bash under Spaka's
// bubblewrap (ADR 0025).
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { systemTmp } from "../confinement";
import type { LinuxConfine } from "../linux-sandbox";
import { type Confine, longPath } from "../windows-sandbox";

export type ShellPlace = {
  projectDir: string;
  /** Folders the shell may read although they sit in a denied place (the `node` launcher, the app). */
  readable: string[];
  /** The assembled skills: readable, never written. */
  skillsDir?: string;
  /** On Windows, Spaka's sandbox and the PowerShell it runs the commands in (Q606). */
  windows?: WindowsShell;
  /** On Linux, Spaka's sandbox (ADR 0025). */
  linux?: LinuxShell;
};

export type WindowsShell = {
  confine: Confine;
  /** Windows PowerShell's powershell.exe. */
  powershell: string;
  /** The agent's temporary folder, granted to the sandbox: the maker's is not. */
  tmp: string;
};

export type LinuxShell = {
  confine: LinuxConfine;
  /** The agent's temporary folder, /tmp for its commands: the maker's own /tmp is hidden from them. */
  tmp: string;
};

/** Whether this system has sandbox-exec (Seatbelt), whose profile the shell runs in: macOS. */
export const seatbeltAvailable = (platform = process.platform) => platform === "darwin";

const real = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

const quote = (path: string) => JSON.stringify(path);

/** The folders that hold `dir` inside /Users or /Volumes, nearest first: none for a folder elsewhere. */
function deniedParents(dir: string): string[] {
  const parents: string[] = [];
  for (let at = dirname(dir); /^\/(Users|Volumes)\/./.test(at); at = dirname(at)) parents.push(at);
  return parents;
}

/** The sandbox profile for one project's shell. Later rules win over earlier ones. */
export function sandboxProfile({ projectDir, readable, skillsDir }: ShellPlace): string {
  const project = real(projectDir);
  const skills = skillsDir ? [real(skillsDir)] : [];
  return confinedProfile({
    readable: [project, real(systemTmp), ...readable.map(real), ...skills],
    writable: [project, real(systemTmp), "/private/tmp", "/private/var/folders"],
    // The website's installed packages: Spaka alone writes them (ADR 0013).
    readOnly: [...skills, join(project, "node_modules")],
  });
}

export type Confinement = {
  /** Folders it may read, which sit in a denied place (/Users, /Volumes) or not. */
  readable: string[];
  /** The only folders it may write in, besides the devices a program needs. */
  writable: string[];
  /** Folders inside the writable ones that stay read-only. */
  readOnly?: string[];
  /** When given, the only programs it may start. */
  executables?: string[];
};

/**
 * A sandbox-exec profile that lets a program read the system and the given
 * folders, never the rest of /Users and /Volumes, and write only in the given
 * folders. Later rules win over earlier ones.
 */
export function confinedProfile({ readable, writable, readOnly = [], executables }: Confinement): string {
  const readHere = [...new Set(readable.map(real))];
  // Electron run as Node reads the metadata of each folder above its own, and
  // dies at start when it cannot (SIGTRAP): the app sits under /Users in a
  // checkout, or installed in ~/Applications. Their metadata only; listing
  // them or reading their files stays refused.
  const parents = [...new Set(readHere.flatMap(deniedParents))];
  const fixed = [...new Set(writable.filter((dir) => !dir.startsWith("/dev/")).map(real))];
  return [
    "(version 1)",
    "(allow default)",
    "(deny file-write*)",
    `(allow file-write* ${writable.map((dir) => `(subpath ${quote(real(dir))})`).join(" ")} (literal "/dev/null") (literal "/dev/zero") (regex #"^/dev/tty") (regex #"^/dev/fd/") (literal "/dev/dtracehelper"))`,
    // The writable folders themselves stay: never removed, moved, swapped or made a
    // link to elsewhere, which the next profile, made from their real paths, would
    // then open. Their times, modes and attributes stay the agent's (cp -R, rsync -a,
    // tar). This holds while a folder's parent is not itself writable to the agent.
    ...(fixed.length
      ? [`(deny file-write-unlink file-write-create ${fixed.map((dir) => `(literal ${quote(dir)})`).join(" ")})`]
      : []),
    ...readOnly.map((dir) => `(deny file-write* (subpath ${quote(real(dir))}))`),
    '(deny file-read* (subpath "/Users") (subpath "/Volumes"))',
    `(allow file-read* (literal "/Users") ${readHere.map((dir) => `(subpath ${quote(dir)})`).join(" ")})`,
    ...(parents.length
      ? [`(allow file-read-metadata ${parents.map((dir) => `(literal ${quote(dir)})`).join(" ")})`]
      : []),
    ...(executables
      ? [
          "(deny process-exec)",
          `(allow process-exec ${executables.map((f) => `(literal ${quote(real(f))})`).join(" ")})`,
        ]
      : []),
  ].join("\n");
}

export type ShellResult = { code: number | null; output: string; timedOut: boolean };

/**
 * Put before each PowerShell command: no progress records, output in UTF-8,
 * and files read and written in UTF-8, where Windows PowerShell's own are the
 * system's code page (Set-Content) and UTF-16 (>).
 */
const POWERSHELL_PRELUDE =
  "$ProgressPreference = 'SilentlyContinue'; try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}; $OutputEncoding = [System.Text.Encoding]::UTF8; $PSDefaultParameterValues['*:Encoding'] = 'utf8'\n";

/**
 * The script that runs one command in PowerShell: the prelude, the command as
 * it is, and its exit code as `-Command` gives it (the native program's, or 1
 * when its last statement failed). Read as UTF-8 for its byte order mark.
 */
export function powershellScript(command: string): string {
  return `\uFEFF${POWERSHELL_PRELUDE}${command}\n$spakaOk = $?; if (-not $spakaOk) { if ($LASTEXITCODE) { exit $LASTEXITCODE } else { exit 1 } }\n`;
}

/**
 * PowerShell's arguments for a script file. A file, rather than the command
 * on the command line, so that no quoting of Windows's can change it, and not
 * `-EncodedCommand`, with which PowerShell writes its errors as CLIXML.
 */
export function powershellArgs(script: string): string[] {
  return ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script];
}

/** The program, arguments and environment that run a command, confined. */
async function shellCommand(
  command: string,
  place: ShellPlace,
  env: Record<string, string>,
): Promise<{ file: string; args: string[]; env: Record<string, string>; script?: string }> {
  const { windows, linux } = place;
  if (linux) {
    const [file, args] = await linux.confine("/bin/bash", ["-c", command], {
      write: [place.projectDir],
      read: [...place.readable, ...(place.skillsDir ? [place.skillsDir] : [])],
      // The website's installed packages: Spaka alone writes them (ADR 0013).
      readOnly: [join(real(place.projectDir), "node_modules")],
      tmp: linux.tmp,
    });
    return { file, args, env: { ...env, TMPDIR: "/tmp", PWD: real(place.projectDir) } };
  }
  if (!windows)
    return {
      file: "/usr/bin/sandbox-exec",
      args: ["-p", sandboxProfile(place), "/bin/bash", "-c", command],
      env: { ...env, PWD: real(place.projectDir) },
    };
  const tmp = longPath(windows.tmp);
  // In the agent's temporary folder, which the sandbox lets PowerShell read; removed once it ran.
  const script = join(tmp, `spaka-command-${randomUUID()}.ps1`);
  const [file, args] = await windows.confine(windows.powershell, powershellArgs(script), {
    write: [place.projectDir, windows.tmp],
    read: [...place.readable, ...(place.skillsDir ? [place.skillsDir] : [])],
  });
  writeFileSync(script, powershellScript(command));
  return { file, args, env: { ...env, TEMP: tmp, TMP: tmp }, script };
}

/**
 * Runs one command in the project folder, confined: bash in the sandbox on
 * macOS and Linux, PowerShell under Spaka's sandbox on Windows; its output, cut
 * to the last 30,000 characters.
 */
export async function runShell(
  command: string,
  place: ShellPlace,
  env: Record<string, string>,
  { signal, timeoutMs = 120_000 }: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<ShellResult> {
  let run: Awaited<ReturnType<typeof shellCommand>>;
  try {
    run = await shellCommand(command, place, env);
  } catch (error) {
    return { code: null, output: `Spaka's sandbox could not start: ${(error as Error).message}`, timedOut: false };
  }
  return new Promise((resolve) => {
    const child = spawn(run.file, run.args, {
      // On Windows by its long name: PowerShell would expand a short one by
      // listing the folders above, which the sandbox does not let it.
      cwd: place.windows ? longPath(place.projectDir) : real(place.projectDir),
      env: run.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    // On Windows a command's own processes live on once its shell is stopped: its whole tree is.
    const stop = () => {
      if (process.platform === "win32" && child.pid)
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }).on("error", () => {});
      else child.kill("SIGKILL");
    };
    let output = "";
    const add = (chunk: Buffer) => {
      output = (output + chunk.toString("utf8")).slice(-30_000);
    };
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    const abort = () => stop();
    signal?.addEventListener("abort", abort, { once: true });
    const removeScript = () => {
      if (run.script) rmSync(run.script, { force: true });
    };
    child.on("close", (code) => {
      removeScript();
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      resolve({ code, output, timedOut });
    });
    child.on("error", (e) => {
      removeScript();
      clearTimeout(timer);
      resolve({ code: null, output: String(e.message), timedOut: false });
    });
  });
}
