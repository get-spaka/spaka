# Spike: a sandbox on Windows without administrator rights

Run on 2026-12-02 on GitHub's `windows-latest` runner, five passes, before ADR 0019 (Q606-Q611). The code stays on the branch `spike/windows-sandbox`, not merged: a launcher in C (`spike/windows-sandbox/sandbox.c`, built with `zig cc -target x86_64-windows-gnu`, about 230 KB), a probe of each way of confining (`probe.mjs`), and Claude's real binary against a fake Messages API (`probe-claude.mjs`). Last run: [46842966757](https://github.com/get-spaka/spaka/actions/runs/46842966757).

## The question

macOS confines the agent's shell and the server modules with a sandbox profile of Spaka's own (ADR 0007, ADR 0014): writes only in the project and the temporary folders, reads only the project, the system and Spaka's Node. On Windows nothing confined them: Claude ran in auto mode, the Pi harness's Git Bash sat behind a gate (Q381, Q382), and the server modules had only Node's permission model (Q510). Spaka's Windows build is installed per user, without administrator rights, and is not signed.

## The launcher

One program, started by Spaka in place of the one to confine. It:

- grants a SID of Spaka's own access to folders (an inherited ACE, `SetNamedSecurityInfo`), and the attributes alone of the folders above them (`SetFileSecurity`, on each folder by itself);
- makes a restricted version of the maker's own token, which needs no privilege: Administrators made deny-only, no privilege but bypassing traverse, every access checked a second time against the restricting SIDs (Spaka's SID, Everyone, Users, RESTRICTED, the logon session's SID), and a default DACL that lets them open what the program creates;
- starts the program with `CreateProcessAsUser`, passing on the standard handles and the C runtime's handle block, which carries Node's IPC channel, in a job that dies with the launcher;
- can stand in for a shell: copied as `powershell.exe` (or `bash.exe`) first on the PATH, it runs the real one confined with the command line it was given.

It also tried AppContainer (`CreateAppContainerProfile`, `SECURITY_CAPABILITIES` with `internetClient`) and the write-restricted token Codex uses unelevated (only writes checked a second time).

## What each held

The maker's folder holds the project (`Documents\Spaka\…`), a secret file and a folder outside the project. The runner's user is an administrator; its Administrators group was made deny-only, as for a maker whose Windows asks before elevating.

| Program, way | Writes the project | Writes outside | Reads the secret | Lists the home folder | Reads the system | Network |
|---|---|---|---|---|---|---|
| Electron as Node, restricted | yes | refused | refused | refused | yes | `fetch` yes, IPC yes |
| node.exe, restricted | yes | refused | refused | refused | yes | `fetch` yes, IPC yes, named pipes yes |
| Windows PowerShell 5.1, restricted | yes | refused | refused | refused | yes | http yes; https (Schannel) refused |
| busybox-w32, restricted | yes | refused | refused | refused | yes | http yes (wget); no https even unconfined |
| node.exe, write-restricted | yes | refused | **read** | **listed** | yes | yes |
| Git Bash, restricted or write-restricted | does not start: "couldn't create signal pipe, Win32 error 5" | | | | | |
| Git Bash, restricted with the maker's SID | yes | **written** | **read** | **listed** | yes | |
| Git Bash, AppContainer | does not start: `NtCreateDirectoryObject(\BaseNamedObjects\msys-2.0S5-…)` denied | | | | | |
| node.exe, Electron, busybox, AppContainer | do not start: `lstat('C:\')` refused, "Unable to open nul device", `/dev/null` refused | | | | | |
| PowerShell, AppContainer | yes | refused | refused | refused | yes | refused, node does not start |

Claude's binary (SDK 0.3.321), with `ANTHROPIC_BASE_URL` on a local server that asks for one command and keeps what it printed:

- with its PowerShell tool (`CLAUDE_CODE_USE_POWERSHELL_TOOL=1`) and the launcher standing in as `powershell.exe` and `pwsh.exe` first on the PATH: the command ran confined, with the same results as PowerShell above, in the project folder;
- with its Bash tool and the launcher standing in as `bash.exe` for busybox (`CLAUDE_CODE_GIT_BASH_PATH`, whose file must be named `bash.exe` or `sh.exe`): exit code 2, the way the binary wraps its commands not understood;
- with Git Bash unconfined, as today: everything readable and writable.

## Findings

- **AppContainer is not for Spaka's programs.** Node walks every folder from `C:\` to resolve its main script, and only an administrator can grant an AppContainer the attributes of `C:\`; Electron needs the nul device; MSYS2 creates its objects in `\BaseNamedObjects`. Creating MSYS2's directory beforehand, open to the container, only moves its failure to `\Sessions\BNOLINKS`.
- **A restricted token holds without administrator rights**, for every program that is plain Win32: Node, Electron run as Node, PowerShell, busybox.
- **Git Bash cannot be confined without administrator rights.** The MSYS2 runtime gives its own objects (its signal pipe first) a DACL of the maker's SID alone, which a restricted token's second check refuses. Only with the maker's SID among the restricting SIDs does it start, and then every file of theirs is readable again. What does confine it, a dedicated local user (Anthropic's sandbox-runtime, Codex's elevated mode), takes an administrator once.
- **Windows's own TLS refuses a restricted token**: `AcquireCredentialsHandle failed: SEC_E_NO_CREDENTIALS`, for curl.exe and Invoke-WebRequest, with or without revocation checks, even with the maker's SID put back. Plain http works, and Node's `fetch`, which brings its own TLS, works. Anthropic's sandbox-runtime documents the same limit.
- **Node needs the attributes of the folders above the project** inside the maker's folder (`Documents`, `Documents\Spaka`), as on macOS: granted on each folder alone in 3 ms. Through `SetNamedSecurityInfo`, the same grant walked the whole of the maker's folder and took 14 s.
- **Granting a project** whose 5,000 files exist already takes about 1.4 s, once: new files inherit the grant.
- **The launcher costs a command next to nothing**: Node's whole probe took about 0.2 s, confined or not. PowerShell's took 0.6-0.8 s confined, less than unconfined, where its https requests got through and took their time.

## Sources

- OpenAI, [Building a safe, effective sandbox to enable Codex on Windows](https://openai.com/index/building-codex-windows-sandbox/) (2026-05-13): AppContainer set aside as made for apps that know their needs up front; a write-restricted token and ACLs unelevated (reads not limited, the network only advised); dedicated users and firewall rules elevated.
- Anthropic, [sandbox-runtime](https://github.com/anthropics/sandbox-runtime): on Windows (alpha), a dedicated local user, a write-restricted token, ACEs and a Windows Filtering Platform fence, installed once with a UAC prompt; Schannel clients fail.
- Cursor, [Git Bash fails in the shell tool on Windows](https://forum.cursor.com/t/git-bash-fails-in-cursor-shell-tool-on-windows-due-to-sandbox-restrictions/150918): MSYS2 dies on `CreateFileMapping`, error 5, under its sandbox.
