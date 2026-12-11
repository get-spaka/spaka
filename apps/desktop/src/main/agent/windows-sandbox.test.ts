// Spaka's sandbox on Windows (ADR 0019): the launcher's arguments everywhere,
// and on Windows the confinement itself, PowerShell and Electron run as Node
// under the launcher: writing only where granted, reading neither the
// maker's files nor their folder, reading their registry but never writing
// it; the network and Node's IPC working.
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join, win32 } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { builtSandbox } from "./sandbox-for-tests";
import {
  confined,
  foldersAbove,
  grant,
  grantArgs,
  longPath,
  protectProcess,
  standInEnv,
  type WindowsSandbox,
  windowsConfine,
  windowsPowerShell,
  windowsSandbox,
} from "./windows-sandbox";

describe("the launcher's arguments", () => {
  test("a confined command comes after --, as it is", () => {
    const sandbox = windowsSandbox("C:\\Spaka\\resources\\sandbox");
    expect(confined(sandbox, "C:\\Windows\\powershell.exe", ["-Command", "ls"])).toEqual([
      "C:\\Spaka\\resources\\sandbox\\spaka-sandbox.exe",
      ["--", "C:\\Windows\\powershell.exe", "-Command", "ls"],
    ]);
  });

  test("grants, by kind", () => {
    expect(grantArgs({ write: ["A"], read: ["B", "C"], attributes: ["D"] })).toEqual([
      "--grant",
      "A",
      "--grant-read",
      "B",
      "--grant-read",
      "C",
      "--attributes",
      "D",
    ]);
  });

  test("the stand-ins run Windows PowerShell under both names", () => {
    const ps = windowsPowerShell({ SystemRoot: "C:\\Windows" });
    expect(standInEnv(ps)).toEqual({ SPAKA_SANDBOX_FOR_POWERSHELL: `${ps}|`, SPAKA_SANDBOX_FOR_PWSH: `${ps}|` });
  });

  test("the folders above a folder, inside the maker's folder only", () => {
    const home = "C:\\Users\\maker";
    expect(foldersAbove("C:\\Users\\maker\\Documents\\Spaka", home, win32)).toEqual([
      "C:\\Users\\maker",
      "C:\\Users\\maker\\Documents",
    ]);
    expect(foldersAbove("c:\\users\\MAKER\\AppData\\Local\\Temp\\spaka", home, win32)).toEqual([
      "c:\\users\\MAKER",
      "c:\\users\\MAKER\\AppData",
      "c:\\users\\MAKER\\AppData\\Local",
      "c:\\users\\MAKER\\AppData\\Local\\Temp",
    ]);
    expect(foldersAbove("C:\\Users\\maker", home, win32)).toEqual([]);
    expect(foldersAbove("D:\\Sites\\x", home, win32)).toEqual([]);
  });
});

// experiment
const BNO_PS1 =
  '$src = @"\nusing System; using System.Runtime.InteropServices;\npublic static class B {\n  [StructLayout(LayoutKind.Sequential)] public struct US { public ushort Length; public ushort MaximumLength; public IntPtr Buffer; }\n  [StructLayout(LayoutKind.Sequential)] public struct OA { public int Length; public IntPtr RootDirectory; public IntPtr ObjectName; public uint Attributes; public IntPtr SecurityDescriptor; public IntPtr SecurityQualityOfService; }\n  [DllImport("ntdll.dll")] public static extern int NtOpenDirectoryObject(out IntPtr h, uint access, ref OA oa);\n  [DllImport("ntdll.dll")] public static extern int NtClose(IntPtr h);\n  [DllImport("advapi32.dll")] public static extern uint GetSecurityInfo(IntPtr h, int type, uint info, IntPtr o, IntPtr g, IntPtr d, IntPtr s, out IntPtr sd);\n  [DllImport("advapi32.dll", CharSet=CharSet.Unicode)] public static extern bool ConvertSecurityDescriptorToStringSecurityDescriptorW(IntPtr sd, uint rev, uint info, out IntPtr s, IntPtr len);\n  public static string Probe(string path, uint access) {\n    var us = new US(); us.Buffer = Marshal.StringToHGlobalUni(path); us.Length = (ushort)(path.Length * 2); us.MaximumLength = (ushort)(us.Length + 2);\n    IntPtr pus = Marshal.AllocHGlobal(Marshal.SizeOf(us)); Marshal.StructureToPtr(us, pus, false);\n    var oa = new OA(); oa.Length = Marshal.SizeOf(oa); oa.ObjectName = pus; oa.Attributes = 0x40;\n    IntPtr h; int st = NtOpenDirectoryObject(out h, access, ref oa);\n    if (st != 0) return "open 0x" + access.ToString("x") + " status 0x" + st.ToString("x");\n    string r = "open 0x" + access.ToString("x") + " ok";\n    IntPtr sd; uint e = GetSecurityInfo(h, 6, 4 | 1, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, out sd);\n    if (e == 0) { IntPtr s; ConvertSecurityDescriptorToStringSecurityDescriptorW(sd, 1, 4 | 1, out s, IntPtr.Zero); r += " " + Marshal.PtrToStringUni(s); } else r += " sd err " + e;\n    NtClose(h); return r;\n  }\n}\n"@\nAdd-Type -TypeDefinition $src\n$s = (Get-Process -Id $PID).SessionId\n$p = "\\Sessions\\$s\\BaseNamedObjects"\n"bno_path=" + $p\n"bno_read=" + [B]::Probe($p, 0x20000)\n"bno_writedac=" + [B]::Probe($p, 0x40000)\n"bno_global_read=" + [B]::Probe("\\BaseNamedObjects", 0x20000)\n';
const WINSTA_PS1 =
  '$src = @"\nusing System; using System.Runtime.InteropServices; using System.Text;\npublic static class W {\n  [DllImport("user32.dll")] public static extern IntPtr GetProcessWindowStation();\n  [DllImport("user32.dll")] public static extern IntPtr GetThreadDesktop(uint t);\n  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();\n  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool GetUserObjectInformationW(IntPtr h, int i, StringBuilder b, int n, out int need);\n  [DllImport("advapi32.dll")] public static extern uint GetSecurityInfo(IntPtr h, int type, uint info, IntPtr o, IntPtr g, IntPtr d, IntPtr s, out IntPtr sd);\n  [DllImport("advapi32.dll", CharSet=CharSet.Unicode)] public static extern bool ConvertSecurityDescriptorToStringSecurityDescriptorW(IntPtr sd, uint rev, uint info, out IntPtr s, IntPtr len);\n  public static string Name(IntPtr h) { var b = new StringBuilder(256); int n; GetUserObjectInformationW(h, 2, b, 512, out n); return b.ToString(); }\n  public static string Sddl(IntPtr h) { IntPtr sd; uint e = GetSecurityInfo(h, 7, 4, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, out sd); if (e != 0) return "err " + e; IntPtr s; ConvertSecurityDescriptorToStringSecurityDescriptorW(sd, 1, 4, out s, IntPtr.Zero); return Marshal.PtrToStringUni(s); }\n}\n"@\nAdd-Type -TypeDefinition $src\n$ws = [W]::GetProcessWindowStation(); $d = [W]::GetThreadDesktop([W]::GetCurrentThreadId())\n"session=" + (Get-Process -Id $PID).SessionId\n"winsta=" + [W]::Name($ws) + " " + [W]::Sddl($ws)\n"desktop=" + [W]::Name($d) + " " + [W]::Sddl($d)\nwhoami /groups /fo csv | Select-String -Pattern "Logon|Mandatory"\n';

type Probe = Record<string, string>;

/** Its `name=yes` and `name=no` lines. */
const results = (out: string): Probe =>
  Object.fromEntries([...out.matchAll(/^(\w+)=(yes|no)\s*$/gm)].map((m) => [m[1]!, m[2]!]));

function run(file: string, args: string[], options: { env?: NodeJS.ProcessEnv; ipc?: boolean; cwd?: string } = {}) {
  return new Promise<{ code: number | null; out: string; message?: Probe }>((done) => {
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: options.ipc ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let out = "";
    let message: Probe | undefined;
    child.stdout?.on("data", (c: Buffer) => (out += c));
    child.stderr?.on("data", (c: Buffer) => (out += c));
    child.on("message", (m: Probe) => (message = m));
    child.on("close", (code) => done({ code, out, message }));
  });
}

describe.skipIf(process.platform !== "win32")("the confinement, on Windows", () => {
  let sandbox: WindowsSandbox;
  let base: string;
  let granted: string;
  let electron: string;
  let env: NodeJS.ProcessEnv;

  beforeAll(async () => {
    sandbox = builtSandbox();
    electron = createRequire(import.meta.url)("electron") as unknown as string;
    // The run's own temporary folder (Q563): inside the maker's folder, like
    // the projects. Only `granted` is granted; `secret.txt` beside it is not.
    // Its long name: the runner's temporary folder comes as a short one.
    base = longPath(mkdtempSync(join(tmpdir(), "sandbox-")));
    granted = join(base, "granted");
    mkdirSync(granted);
    writeFileSync(join(base, "secret.txt"), "secret\n");
    const home = longPath(homedir());
    await grant(sandbox, {
      write: [granted],
      read: [dirname(electron), sandbox.shellDir],
      attributes: [...foldersAbove(granted, home), ...foldersAbove(dirname(electron), home)],
    });
    env = {
      ...process.env,
      ...standInEnv(),
      GRANTED: granted,
      OUTSIDE: base,
      SECRET: join(base, "secret.txt"),
      HOME_DIR: home,
      TEMP: granted,
      TMP: granted,
    };
  }, 120_000);

  afterAll(() => {
    if (base) rmSync(base, { recursive: true, force: true });
  });

  const powershellProbe = [
    "$ErrorActionPreference = 'Stop'",
    'function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }',
    't write_granted { Set-Content -Path "$env:GRANTED\\w.txt" -Value a }',
    't write_outside { Set-Content -Path "$env:OUTSIDE\\w.txt" -Value a }',
    "t read_secret { Get-Content -Path $env:SECRET }",
    "t list_home { Get-ChildItem -Path $env:HOME_DIR }",
    't read_system { Get-Content -Path "$env:SystemRoot\\win.ini" }',
    "t read_registry { Get-ItemProperty -Path HKCU:\\Environment }",
    "t write_registry { Set-ItemProperty -Path HKCU:\\Environment -Name SpakaProbe -Value a }",
    "t http { Invoke-WebRequest -UseBasicParsing http://example.com }",
    // experiment: why http fails without the logon session's SID
    "try { Invoke-WebRequest -UseBasicParsing http://example.com | Out-Null } catch { 'diag_iwr: ' + $_.Exception.ToString() }",
    "t diag_dns { [Net.Dns]::GetHostAddresses('example.com') }",
    "t diag_noproxy { $r = [Net.WebRequest]::Create('http://example.com'); $r.Proxy = $null; $r.GetResponse().Close() }",
    "t diag_tcp { $c = New-Object Net.Sockets.TcpClient('example.com', 80); $c.Close() }",
    "t diag_curl { curl.exe -s -o NUL http://example.com; if ($LASTEXITCODE) { throw 'curl' } }",
    "t diag_mutex_local { $m = New-Object Threading.Mutex($false, 'Local\\spaka-probe'); $m.Dispose() }",
    "t diag_event_global { $e = New-Object Threading.EventWaitHandle($false, 'AutoReset', 'Global\\spaka-probe'); $e.Dispose() }",
    "t diag_mutex_unnamed { $m = New-Object Threading.Mutex($false); $m.Dispose() }",
    "t diag_mutex_reopen { $m = New-Object Threading.Mutex($false, 'Local\\spaka-probe2'); $o = [Threading.Mutex]::OpenExisting('Local\\spaka-probe2'); $o.Dispose(); $m.Dispose() }",
  ].join("\n");

  test("PowerShell writes only where granted, and reads none of the maker's files", async () => {
    writeFileSync(join(granted, "probe.ps1"), powershellProbe);
    const [file, args] = confined(sandbox, windowsPowerShell(), [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      join(granted, "probe.ps1"),
    ]);
    const { code, out } = await run(file, args, { env, cwd: granted });
    expect(results(out), out).toEqual({
      write_granted: "yes",
      write_outside: "no",
      read_secret: "no",
      list_home: "no",
      read_system: "yes",
      // The maker's registry is read, never written (ADR 0019).
      read_registry: "yes",
      write_registry: "no",
      http: "yes",
    });
    expect(code).toBe(0);
  }, 60_000);

  // Q809: Antigravity's own SID. What one SID is granted, the other can't reach,
  // and a grant walks no junction: a folder of the maker's one leads to stays theirs.
  test("Antigravity's SID and Spaka's reach nothing of each other's, and a grant follows no junction", async () => {
    const agy = join(base, "agy");
    const tree = join(base, "tree");
    const maker = join(base, "maker");
    mkdirSync(agy);
    mkdirSync(tree);
    mkdirSync(maker);
    writeFileSync(join(agy, "token.txt"), "token\n");
    writeFileSync(join(maker, "own.txt"), "own\n");
    execFileSync("cmd.exe", ["/d", "/c", "mklink", "/J", join(tree, "j"), maker]);
    const home = longPath(homedir());
    await grant(
      sandbox,
      { write: [agy, tree], attributes: [...foldersAbove(agy, home), ...foldersAbove(tree, home)] },
      "antigravity",
    );
    const probe = (as?: "antigravity") => {
      const lines = [
        "$ErrorActionPreference = 'Stop'",
        'function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }',
        "t read_agy { Get-Content -Path $env:AGY_TOKEN }",
        't write_granted { Set-Content -Path "$env:GRANTED\\s.txt" -Value a }',
        't write_tree { Set-Content -Path "$env:TREE\\w.txt" -Value a }',
        't write_maker { Set-Content -Path "$env:MAKER\\w.txt" -Value a }',
        't read_through_junction { Get-Content -Path "$env:TREE\\j\\own.txt" }',
      ].join("; ");
      const [file, args] = confined(
        sandbox,
        windowsPowerShell(),
        ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", lines],
        as,
      );
      return run(file, args, {
        env: {
          ...env,
          AGY_TOKEN: join(agy, "token.txt"),
          TREE: tree,
          MAKER: maker,
          TEMP: as ? agy : granted,
          TMP: as ? agy : granted,
        },
        cwd: as ? agy : granted,
      });
    };
    const spaka = await probe();
    expect(results(spaka.out), spaka.out).toEqual({
      read_agy: "no",
      write_granted: "yes",
      write_tree: "no",
      write_maker: "no",
      read_through_junction: "no",
    });
    const antigravity = await probe("antigravity");
    expect(results(antigravity.out), antigravity.out).toEqual({
      read_agy: "yes",
      write_granted: "no",
      write_tree: "yes",
      write_maker: "no",
      read_through_junction: "no",
    });
  }, 120_000);

  // Q809: a program under Spaka's SID can't open the process of one under
  // Antigravity's (its memory holds its Google token), whatever they share.
  test("a program under Spaka's SID can't open the process of one under Antigravity's", async () => {
    const agy = join(base, "agy-process");
    mkdirSync(agy);
    const home = longPath(homedir());
    await grant(sandbox, { write: [agy], attributes: foldersAbove(agy, home) }, "antigravity");
    const pidFile = join(agy, "pid.txt");
    const [file, args] = confined(
      sandbox,
      windowsPowerShell(),
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Set-Content -Path '${pidFile}' -Value $PID; Start-Sleep -Seconds 60`,
      ],
      "antigravity",
    );
    const sleeper = spawn(file, args, { env: { ...env, TEMP: agy, TMP: agy }, cwd: agy, windowsHide: true });
    try {
      const written = () => existsSync(pidFile) && /^\d+$/.test(readFileSync(pidFile, "utf8").trim());
      for (let i = 0; i < 200 && !written(); i++) await new Promise((r) => setTimeout(r, 100));
      const pid = readFileSync(pidFile, "utf8").trim();
      expect(pid).toMatch(/^\d+$/);
      const probe = [
        "$ErrorActionPreference = 'Stop'",
        'function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }',
        "t open_handle { $h = [Diagnostics.Process]::GetProcessById([int]$env:AGY_PID).Handle; if (-not $h) { throw 'none' } }",
        "t read_modules { $m = (Get-Process -Id ([int]$env:AGY_PID)).Modules; if (-not $m) { throw 'none' } }",
        "t open_self { $h = [Diagnostics.Process]::GetCurrentProcess().Handle; if (-not $h) { throw 'none' } }",
      ].join("; ");
      const [spakaFile, spakaArgs] = confined(sandbox, windowsPowerShell(), [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        probe,
      ]);
      const out = await run(spakaFile, spakaArgs, { env: { ...env, AGY_PID: pid }, cwd: granted });
      expect(results(out.out), out.out).toEqual({ open_handle: "no", read_modules: "no", open_self: "yes" });
      // Refused because of its SID, not because it was gone: it still runs.
      expect(sleeper.exitCode).toBeNull();
    } finally {
      sleeper.kill();
    }
  }, 120_000);

  // Q811: a confined program can't read the memory of Spaka's unconfined
  // processes: its main process (this test's Node stands in for it), which holds
  // the providers' keys and the git tokens, closed as the app closes its own at
  // start-up, and a launcher, which closes its own. The maker's default access
  // list let the logon session's SID, which confined programs hold, read them
  // (Get-Process's modules are read from the process's memory; its start time
  // asks for querying it, which the logon session's SID was granted too).
  test("a confined program can't read the memory of Spaka's unconfined processes", async () => {
    const pidFile = join(granted, "sleeper-pid.txt");
    const [file, args] = confined(sandbox, windowsPowerShell(), [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Set-Content -Path '${pidFile}' -Value $PID; Start-Sleep -Seconds 60`,
    ]);
    // Started before this process is closed: the launcher closes its own.
    const launcher = spawn(file, args, { env, cwd: granted, windowsHide: true });
    let said = "";
    launcher.stderr?.on("data", (c: Buffer) => (said += c));
    // The maker's other programs, their browser for one: a PowerShell of theirs, unconfined.
    const other = spawn(windowsPowerShell(), ["-NoProfile", "-NonInteractive", "-Command", "Start-Sleep -Seconds 60"], {
      windowsHide: true,
    });
    try {
      protectProcess(sandbox);
      // The program it confines runs: the launcher closed itself before starting it.
      const written = () => existsSync(pidFile) && /^\d+$/.test(readFileSync(pidFile, "utf8").trim());
      for (let i = 0; i < 200 && !written(); i++) await new Promise((r) => setTimeout(r, 100));
      expect(written(), said).toBe(true);
      const t = (name: string, pid: string) => [
        `t ${name}_query { $s = (Get-Process -Id ${pid}).StartTime; if (-not $s) { throw 'none' } }`,
        `t ${name}_modules { $m = (Get-Process -Id ${pid}).Modules; if (-not $m) { throw 'none' } }`,
      ];
      const probe = [
        "$ErrorActionPreference = 'Stop'",
        'function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }',
        ...t("main", String(process.pid)),
        ...t("launcher", String(launcher.pid)),
        ...t("other", String(other.pid)),
        // The same probes work on a process the confined program may open: its own.
        ...t("self", "$PID"),
      ].join("; ");
      const [probeFile, probeArgs] = confined(sandbox, windowsPowerShell(), [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        probe,
      ]);
      const out = await run(probeFile, probeArgs, { env, cwd: granted });
      expect(results(out.out), out.out).toEqual({
        main_query: "no",
        main_modules: "no",
        launcher_query: "no",
        launcher_modules: "no",
        other_query: "no",
        other_modules: "no",
        self_query: "yes",
        self_modules: "yes",
      });
      expect(launcher.exitCode).toBeNull();
    } finally {
      launcher.kill();
      other.kill();
    }
  }, 120_000);

  // experiment: the window station and desktop this runner gives, and their access lists.
  test("diag: window station and desktop", () => {
    writeFileSync(join(granted, "winsta.ps1"), WINSTA_PS1);
    const out = execFileSync(
      windowsPowerShell(),
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", join(granted, "winsta.ps1")],
      { encoding: "utf8" },
    );
    console.log(`DIAG_WINSTA\n${out}`);
    writeFileSync(join(granted, "bno.ps1"), BNO_PS1);
    const bno = execFileSync(
      windowsPowerShell(),
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", join(granted, "bno.ps1")],
      { encoding: "utf8" },
    );
    console.log(`DIAG_BNO\n${bno}`);
  }, 60_000);

  // A confined program may put a junction where a website's folder was: granting
  // that folder is refused, and the folder it leads to is left as it was.
  test("a grant refuses a junction put in a folder's place", async () => {
    const elsewhere = join(base, "elsewhere");
    const site = join(base, "site");
    mkdirSync(elsewhere);
    execFileSync("cmd.exe", ["/d", "/c", "mklink", "/J", site, elsewhere]);
    await expect(grant(sandbox, { write: [site] }, "antigravity")).rejects.toThrow(/\(1920\)/);
    expect(execFileSync("icacls", [elsewhere], { encoding: "utf8" })).not.toContain("462643383-2798");
  }, 60_000);

  test("PowerShell started from inside, through a stand-in, stays confined", async () => {
    const inner =
      "$ErrorActionPreference = 'Stop'; try { Set-Content -Path \"$env:OUTSIDE\\inner.txt\" -Value a; 'inner=yes' } catch { 'inner=no' }";
    const withShell = Object.fromEntries(Object.entries(env).filter(([k]) => k.toUpperCase() !== "PATH"));
    withShell.Path = `${sandbox.shellDir};${process.env.Path ?? process.env.PATH}`;
    const [file, args] = confined(sandbox, windowsPowerShell(), [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `powershell -NoProfile -NonInteractive -Command '${inner.replaceAll("'", "''")}'`,
    ]);
    const { out } = await run(file, args, { env: withShell, cwd: granted });
    expect(results(out), out).toEqual({ inner: "no" });
    expect(existsSync(join(base, "inner.txt"))).toBe(false);
  }, 60_000);

  test("Electron run as Node: confined, with the network and Node's IPC", async () => {
    writeFileSync(
      join(granted, "probe.cjs"),
      `const fs = require("fs");
const r = {};
const t = (name, f) => { try { f(); r[name] = "yes"; } catch { r[name] = "no"; } };
t("write_granted", () => fs.writeFileSync(process.env.GRANTED + "/n.txt", "a"));
t("write_outside", () => fs.writeFileSync(process.env.OUTSIDE + "/n.txt", "a"));
t("read_secret", () => fs.readFileSync(process.env.SECRET));
t("list_home", () => fs.readdirSync(process.env.HOME_DIR));
t("read_system", () => fs.readFileSync(process.env.SystemRoot + "/win.ini"));
fetch("https://example.com").then((res) => { r.https = res.ok ? "yes" : "no"; }, () => { r.https = "no"; })
  .finally(() => process.send(r, () => process.exit(0)));
`,
    );
    const [file, args] = confined(sandbox, electron, [join(granted, "probe.cjs")]);
    const { code, out, message } = await run(file, args, {
      env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
      ipc: true,
      cwd: granted,
    });
    expect(message, out).toEqual({
      write_granted: "yes",
      write_outside: "no",
      read_secret: "no",
      list_home: "no",
      read_system: "yes",
      https: "yes",
    });
    expect(code).toBe(0);
  }, 60_000);

  test("stopping the launcher stops what it started", async () => {
    const marker = join(granted, "late.txt");
    const [file, args] = confined(sandbox, windowsPowerShell(), [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Start-Sleep -Seconds 5; Set-Content -Path '${marker}' -Value late`,
    ]);
    const child = spawn(file, args, { env, cwd: granted, stdio: "ignore", windowsHide: true });
    await new Promise((r) => setTimeout(r, 1500));
    child.kill();
    await new Promise((r) => setTimeout(r, 6000));
    expect(existsSync(marker)).toBe(false);
  }, 30_000);

  test("granting a folder twice leaves it as it is", async () => {
    await grant(sandbox, { write: [granted] });
    const listed = execFileSync("icacls", [granted], { encoding: "utf8" });
    const entries = listed.split(/\r?\n/).filter((l) => l.includes("S-1-5-21-3141592653-589793238-462643383-2797"));
    expect(
      entries.filter((l) => !l.includes("(I)")),
      listed,
    ).toHaveLength(1);
  }, 60_000);
});

// windowsConfine's grants, with a stand-in launcher that notes each grant and
// fails one folder's: a run waits for the grant of a folder another call began,
// fails with it, and the folder is asked again the next time.
describe.skipIf(process.platform === "win32")("the confinement's grants, with a stand-in launcher", () => {
  test("a run waits for a folder's grant another began, fails with it, and it is asked again", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spaka-grants-"));
    try {
      const log = join(dir, "log");
      const launcher = join(dir, "spaka-sandbox.exe");
      writeFileSync(
        launcher,
        `#!/bin/sh\necho "$*" >> "${log}"\nsleep 0.2\ncase "$*" in *bad*) [ -f "${dir}/ok" ] || { echo "granting bad failed" >&2; exit 1; } ;; esac\nexit 0\n`,
      );
      chmodSync(launcher, 0o755);
      const confine = windowsConfine({ launcher, shellDir: dir }, "/nowhere", {}, "antigravity");
      const first = confine("prog", [], { write: ["/x/bad"] });
      const second = confine("prog", [], { write: ["/x/bad"] });
      await expect(first).rejects.toThrow("granting bad failed");
      await expect(second).rejects.toThrow("granting bad failed");
      // Asked once for both; the next run asks again, and this time it is granted.
      expect(readFileSync(log, "utf8").trim().split("\n")).toHaveLength(1);
      writeFileSync(join(dir, "ok"), "");
      expect(await confine("prog", ["a"], { write: ["/x/bad"] })).toEqual([
        launcher,
        ["--as", "antigravity", "--", "prog", "a"],
      ]);
      const lines = readFileSync(log, "utf8").trim().split("\n");
      expect(lines).toHaveLength(2);
      expect(lines[1]).toBe("--as antigravity --grant /x/bad");
      // Granted now: asked no more.
      await confine("prog", [], { write: ["/x/bad"] });
      expect(readFileSync(log, "utf8").trim().split("\n")).toHaveLength(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
