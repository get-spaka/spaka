# Spaka v2: build plan for the sandbox on Windows (ADR 0019, Q606-Q611, Q614)

## Status (2026-12-02): built; the confinement holds on Windows CI; the PR stack awaits your review

| Slice | Done | Commits |
|---|---|---|
| 0. The spike on the Windows runner | ✅ | branch `spike/windows-sandbox` (not merged), [report](../spikes/windows-sandbox.md) |
| 1. The `spaka-sandbox.exe` launcher | ✅ | 001227f, 0163009 (PR #60) |
| 2. The granted rights, and the server modules confined | ✅ | 9de4617, 8366e66, ed558b9 (PR #62) |
| 3. The Pi harness on Windows: a PowerShell tool, no more gate | ✅ | 89e9bc3, 37ea6cf (PR #63) |
| 4. Claude on Windows: its PowerShell tool confined, without auto mode | ✅ | 8a7b182, 243c0e1, 63afb14 (PR #64) |
| 5. No more Git for Windows at first launch | ✅ | 9260e9e (PR #65) |
| 6. The check on Windows CI, and the documentation | ✅ | 54da67d (PR #66); [full Windows run](https://github.com/get-spaka/spaka/actions/runs/46878770994) |

## Context

You wanted Spaka to have a system sandbox on Windows, as on macOS. Until now, nothing there confined the agent's shell or the server modules. Claude ran in auto mode, the Pi harness's Git Bash went through a gate (Q381, Q382), and the server modules had only Node's permission model (Q510).

The spike, five passes on GitHub's Windows runner, found a single mechanism that confines without administrator rights and lets Spaka's programs run: a **restricted token**.

- Node, Electron run as Node and Windows PowerShell hold up under it: writing only in the granted folders, the user's folder neither read nor listed, the network and Node's IPC intact.
- AppContainer stops Node, Electron and MSYS2 as soon as they start.
- Git Bash does not start under any token that keeps the user's files out of reach.
- Claude's real binary ran its confined PowerShell tool, against a fake API, without a key.

Your choices (2026-12-02), in `docs/v2.0-decisions.md` (section "The sandbox on Windows") and [ADR 0019](../adr/0019-on-windows-the-agents-shell-is-powershell-under-a-restricted-token.md):

- **Q606**: the agent's shell on Windows is Windows PowerShell, confined by Spaka's launcher. It is Claude's PowerShell tool, and a PowerShell tool for the Pi.
- **Q607**: once the confinement is checked on Windows CI, the shell there is treated as on macOS (Q221). Claude leaves auto mode, Spaka allows each command of its PowerShell tool, and the Pi's gate goes away.
- **Q608**: no more Git for Windows at first launch.
- **Q609**: a single SID for all of Spaka. The agent of one site could read the other projects.

With the plan, you approved two more decisions:

- **Q610**: the server modules run under the same token, on top of Node's permissions.
- **Q611**: on Windows, the agent's instructions tell it to download with node. Windows' TLS (Schannel) refuses restricted tokens: `Invoke-WebRequest` and `curl.exe` fail over https, while Node's `fetch` works.

## Technical choices (without a new product decision)

**The launcher, `spaka-sandbox.exe`**

It is the spike's program, cleaned up, in `apps/desktop/native/windows-sandbox/sandbox.c`. It keeps only the restricted token: no more AppContainer, no more write-restricted, no more `--objdir`.

- **The token.** We start from the user's token, with these settings:
  - Administrators becomes deny-only;
  - no privilege, except traversal;
  - the restricting SIDs are Spaka's SID, Everyone, Users and the logon session's;
  - the default DACL lets them open what the program creates.

  Spaka's SID is a constant, `S-1-5-21-…`, the same on every machine. Another user of the same machine stays protected by the first check, the one against their own SID.
- **RESTRICTED.** It is removed from the list if slice 1's check shows that PowerShell and Electron do without it. Otherwise, the HKEY_CURRENT_USER key stays readable, and the ADR says so.
- **The job.** It dies with the launcher. It limits the interface: no clipboard, no USER handles outside the job, no system settings, no desktop switching. The check tells whether PowerShell supports it.
- **The handles.** The standard handles and the C runtime's handle block pass through as they are: that is the way Node's IPC channel goes, checked in the spike.
- **Two uses.**
  - `spaka-sandbox.exe -- <command line>` runs the program confined.
  - Copied under the name `powershell.exe` or `pwsh.exe`, it passes itself off as the real one. `SPAKA_SANDBOX_FOR_<NOM>` gives the real program and its first arguments. A nested call, already under the token, runs the real one directly.
- **The rights.** `--grant DIR`, `--grant-read DIR` and `--attributes DIR` grant the rights. They leave alone a folder that already has the SID's entry, so as not to walk the project again at each start.
- **The build.** `zig cc -target x86_64-windows-gnu`, by `apps/desktop/scripts/build-sandbox.mjs`. The script is run by `build` on Windows and by `package:win`. The binary is not versioned. CI installs zig (`mlugg/setup-zig`) in the Windows jobs `test`, `e2e` and `release`. On your Mac, zig is already there.
- **The delivery.** `win.extraResources` puts it in `resources/sandbox/` of the Windows package, with the two copies that play PowerShell.

**The granted rights (`agent/windows-sandbox.ts`)**

At the app's start on Windows, in the background, before the first shell or the first server module, Spaka grants Spaka's SID:

- **write** on the projects' folder (`Documents\Spaka`);
- **write** on the agent's temporary folder, `%TEMP%\Spaka\agent`;
- **read** on the app's folder (the per-user installation, or the checkout's Electron), and in Spaka's data, on `bin` (the `node` launcher), on the assembled skills and on `hosts`;
- **attributes only**, without walking the tree, on the folders above these folders that are in the user's folder (`Documents`, the user's folder itself, `AppData`, `AppData\Local`…).

For the projects that already exist, the first pass walks their files: about 1.4 s for 5,000. Files created afterwards inherit the rights. The server modules' secrets and database folders, in Spaka's data, are granted per site when its process starts.

**The server modules (Q610)**

On Windows, `server-process.ts` runs Electron as Node through the launcher, as `sandbox-exec` does on macOS. The `--permission` arguments stay the same.

**The agent's shell**

- **One shell tool name per system.** It is `Bash` on macOS and `PowerShell` on Windows: a small function `isShellTool`, used by the activity, the turn checks, the live, the questions and the allowing of commands.
- **The Pi.** On Windows, its tool is called `PowerShell`, with the description of Claude's tool. `runShell` runs, through the launcher, `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command <commande>`, with `TEMP` and `TMP` on the agent's temporary folder. `bash-gate.ts` and the "command" card go away.
- **Claude.** On Windows:
  - `CLAUDE_CODE_USE_POWERSHELL_TOOL=1`;
  - `PowerShell` in place of `Bash` in its tools;
  - the folder of the two copies that play PowerShell at the head of its PATH;
  - `TEMP` on the agent's temporary folder, which `additionalDirectories` takes up.

  `confinement.ts` puts `win32` in `SANDBOX_HOLDS`: `acceptEdits`, and the PermissionRequest hook allows the PowerShell tool's commands. The binary's `sandbox` setting stays `enabled: false` on Windows, since it does not exist there.
- **The instructions (Q611).** On Windows, they talk about PowerShell, and say to download with `node -e "…fetch…"`.

## Slices

**1. The launcher.** `sandbox.c`, `build-sandbox.mjs`, zig on CI, `extraResources`. The test `windows-sandbox.test.ts`, on Windows only, runs PowerShell and Electron as Node, confined. It expects this:
- writing in a granted folder: succeeds;
- writing outside that folder: refused;
- reading a file in the user's folder: refused;
- listing that folder: refused;
- an HKCU value: read, never written (Q614);
- Node's https `fetch`: succeeds;
- IPC: succeeds;
- a nested command: succeeds.

The launcher's unit tests on macOS are limited to the command line it is given.

**2. The rights and the server modules.** `windows-sandbox.ts`, called at start. `server-process.ts` goes through the launcher on Windows. The `server-process` test on Windows checks that a module does not read the user's folder, even by a path that `--permission` would let through. That path is the symbolic link from the packages spike: to be tried on Windows, where creating a link needs developer mode.

**3. The Pi.** The PowerShell tool, `runShell` through the launcher, without a gate, and the tool name per system. The `agent-pi-replay` e2e passes on Windows too: on Windows, the recording replays its `rm -f …` as `Remove-Item -Force …` under the tool name `PowerShell`, since that `-f` would be ambiguous for PowerShell.

**4. Claude.** Its tools, its environment, `SANDBOX_HOLDS` and the allowing of PowerShell commands. A test on Windows takes up `probe-claude.mjs` from the spike: the real binary, against a fake API, runs a command that tries to write and read outside the project, and the test reads the refusals in the tool's result.

**5. Git for Windows.** We remove:
- `git-bash.ts` and its test;
- the `GitForWindows.tsx` screen and its IPC channels;
- the Git Bash path given to the agents;
- the `git-for-windows.e2e.ts` e2e.

The first launch on Windows no longer shows this screen: nothing new is drawn, so no visual proposals, unless you want one for what follows.

**6. The check and the documentation.** A PR whose box is ticked runs, on Windows CI, the unit tests (slices 1, 2 and 4), the package (the launcher is indeed in `resources/sandbox/`) and the e2e, the replayed Pi among them. We then update:
- the statuses of ADRs 0007 and 0019;
- "Not verified yet";
- the section "Distributing the app", for what the beta says;
- the release notes;
- this plan's row in `docs/plans/README.md`.

Your try on a real PC is still to do when you have one.

What Windows CI found, fixed in slice 6:
- PowerShell does not start without reading HKCU: RESTRICTED comes back in the token, the registry is read, never written (Q614).
- The temporary folder often arrives under a short name (`C:\Users\RUNNER~1\…`): the folders above were not recognized as being in the user's folder, and PowerShell expands a short name by listing each parent folder, which the sandbox refuses. The folders granted and given to the confined programs are given under their long name.
- A nested launcher cannot put its program in a job of its own under the first one's: it simply runs it, and the first one's job keeps it.
- With `-EncodedCommand`, PowerShell writes its errors in CLIXML even with `-OutputFormat Text`: the Pi's command goes through a temporary script (`-File`), deleted afterwards.
- The e2e replay a recording made on macOS, whose `init` announces `Bash`: on Windows, the isolation check (ADR 0010) rightly stopped it. The replay gives the `init` the shell tool the agent received.
- `Set-Content` writes in the system's code page: the Pi's prelude sets files to UTF-8, and the agent's instructions tell it to change a file's text with its file tools.

## What is not covered

- The network is not filtered: a restricted token does not lend itself to the firewall without a dedicated user.
- What Users or Everyone can read stays readable: the other drives, the folders at the root of `C:\` that allow it.
- The agent of one site can read the other projects (Q609).
- Linux stays without confinement.
