---
status: accepted (2026-12-02, Q606-Q611, Q614; held on the Windows CI); amends ADR 0007 and ADR 0014 on Windows
---

# On Windows, the agent's shell is PowerShell under a restricted token of Spaka's own

ADR 0007 gives the agent a shell inside the operating system's sandbox, and ADR 0014 runs the server modules there too. On macOS a sandbox profile of Spaka's own confines both. On Windows nothing did: Claude's binary has no sandbox there and ran in auto mode, the Pi harness's Git Bash sat behind a gate that is no confinement (Q381, Q382), and the server modules had only Node's permission model, which "does not protect against malicious code" (Q510).

Spaka's Windows build is installed per user, without administrator rights, and is not signed. A spike on GitHub's Windows runner ([report](../spikes/windows-sandbox.md)) found one mechanism that confines without administrator rights and lets Spaka's programs run: a **restricted token**.

- A launcher of Spaka's own, a small program in C, starts the program to confine under a restricted version of the maker's own token. Every access is checked a second time against a short list of SIDs: one of Spaka's own, Everyone, Users, RESTRICTED; never the logon session's, which the maker's processes and the session's named objects let in (Q812). A file of the maker's grants none of them, so the program neither reads nor writes it. The system's files grant Users, so the program reads them.
- Spaka grants its SID the projects' folder, the agent's temporary folder and the app's own folder, by an inherited entry in their access lists, and the attributes alone of the folders above them inside the maker's folder. It takes no privilege.
- The launcher passes on the standard handles and Node's IPC channel, and puts the program in a job that dies with it.

**The agent's shell is Windows PowerShell**, which every Windows has, under that token (Q606). Git Bash cannot be confined there: the MSYS2 runtime gives its own objects an access list of the maker's SID alone, and dies at its start under any token that keeps the maker's files out of reach. Claude's binary runs PowerShell as its PowerShell tool, the launcher standing in as `powershell.exe` and `pwsh.exe` first on the binary's PATH; its Bash tool is turned off. The Pi harness gets a PowerShell tool in place of its Bash. Once the confinement is shown holding on Windows's CI, the shell is treated as on macOS (Q221): Claude leaves auto mode, Spaka grants every command its PowerShell tool runs, and the Pi harness's gate goes (Q607). Git for Windows is no longer asked for (Q608).

**The server modules' process** runs under the same token, besides Node's permission model (Q610).

## Considered options

- **AppContainer**, Windows's own sandbox for apps, which also controls the network by capability. Node resolves its main script by reading every folder from `C:\`, whose attributes only an administrator can grant a container; Electron dies wanting the nul device; MSYS2 cannot create its objects in `\BaseNamedObjects`. It holds PowerShell, without the network or node.
- **A write-restricted token**, as Codex does without elevation: only writes are checked a second time, so Git Bash starts. But every file of the maker's stays readable, which ADR 0007 rests on refusing.
- **A dedicated local user**, as Anthropic's sandbox-runtime and Codex's elevated mode do: Git Bash confined, and the network fenced by the Windows Filtering Platform. It takes an administrator once, a UAC prompt from an app of an unknown publisher, against the per-user install. Schannel fails there too.
- **busybox-w32**, a POSIX shell built from its source and shipped with Spaka, confined under the same token: one kind of shell on both systems. Claude's binary failed to run commands through it standing in as `bash.exe`, it knows no `/c/` paths, and it has no https; and it is a GPL program to build and ship.
- **Git Bash unconfined**, as before: Claude in auto mode, the Pi harness behind its gate, nothing confining the shell.
- **Low integrity**: Windows keeps a low process from writing files of a higher level, but not from reading them.

## Consequences

- One SID for all of Spaka (Q609): the agent of one website could read and write another website's files, which macOS refuses. Node's permission model still keeps a server module to its own project.
- Except Google's Antigravity CLI (Q809): the launcher's `--as antigravity` puts a second SID of Spaka's in place of the first. It may write the CLI's folder in Spaka's data, its temporary folder and the websites it works on, and read its program's folder, the app's and the skills. The CLI keeps a Google token there, which no other confined program may read. A confined program's process and pipes let in its own SID alone of Spaka's: one SID's programs can't open another's. A grant opens its folder itself and refuses a junction put in its place.
- Spaka's own unconfined processes let in the maker and the system alone (Q811): the main process closes itself, its threads and what it starts from then on through the launcher at start-up, and each launcher closes its own process. The maker's default access list lets the logon session's SID read a process's memory: since Q812 the confined token no longer holds it, and this is a second lock.
- The confined token holds no logon session SID (Q812): every process of the maker's lets that SID read its memory, their browser's among them, and every named object of the session lets it in whole. The window station and the desktop let in RESTRICTED, so PowerShell and Node start without it. The session's directory of named objects lets in that SID alone to create objects, so the launcher gives the confined SID that right, by an entry no object inherits: Windows PowerShell's web requests need it (rasapi32.dll does not start otherwise), as does any program that names a mutex or an event. A confined program holds what it made there and opens nothing there by its name, its own objects included; it may still take a name before one of the maker's programs does, as it could with the logon session's SID. Where the maker may not change that directory, the program runs without named objects. What the confined programs can still open is what lets in Everyone, Users or RESTRICTED: Chromium's own children have the access lists Chromium gives them.
- Windows's own TLS refuses a restricted token, so Invoke-WebRequest and curl.exe fail on https; plain http works, and Node's `fetch` works. The agent's instructions on Windows tell it to download with node (Q611).
- Anything the Users group or Everyone may read stays readable: the system, the programs, other disks and folders at the root of `C:\` that grant them. macOS's profile also refuses `/Volumes`. The maker's registry keys that grant RESTRICTED, HKEY_CURRENT_USER among them, are readable too, never writable: PowerShell and .NET do not start without reading them (Q614).
- The network stays open to the shell and the modules, as on macOS: a restricted token cannot be fenced by the firewall without a dedicated user.
- Granting the projects' folder walks it once, about 1.4 s for 5,000 files. Files made later inherit the grant. The entries stay in the access lists. They let in only a program that holds Spaka's SID, so they are left in place, and nothing undoes them on uninstall.
- The agent's shell differs between systems: bash on macOS, PowerShell on Windows. The models know both, and PowerShell names `rm`, `mv`, `cp`, `ls` and `cat` too, with its own options.
- The launcher is a native program of Spaka's own, built from C in the repository, unsigned like the app.
