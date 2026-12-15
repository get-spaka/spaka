---
status: accepted (2026-12-14, with Q814-Q817); amends ADR 0007 and ADR 0014 on Linux
---

# On Linux, the agents and the server modules run under a bubblewrap of Spaka's own

ADR 0007 gives the agent a shell inside the operating system's sandbox, and ADR 0014 runs the server modules there too. On Linux neither was confined: Claude ran in auto mode, the Pi harness had no shell, Antigravity was not offered, and the server modules had only Node's permission model.

Linux has no sandbox ready for an app to use, but it has the means for one, user namespaces, and a small program that uses them, bubblewrap. Ubuntu refuses those namespaces to a program without an AppArmor profile that allows them. A spike on Ubuntu 24.04 and 26.04 ([report](../spikes/linux-sandbox.md)) showed that a `bwrap` shipped in Spaka's `.deb` gets them, and that the confinement holds.

- **Spaka ships its own `bwrap`**, built from a pinned source and linked statically, in `/opt/Spaka/resources/sandbox/`. The package gives it an AppArmor profile of its own, which grants it user namespaces and restricts nothing, beside the app's.
- **What a confined program sees**: the system read-only; the project and the agent's temporary folder writable; the rest of the home, Spaka's data, the other projects Spaka knows, the folders the desktop names for settings and documents wherever they are, removable disks, `/run`, `/var/log` and the temporary folders empty; its own processes alone. The network stays open, as on macOS and Windows.
- **A filter refuses Unix sockets**, through which D-Bus, systemd, X11 or Docker would run a command outside. Only connected pairs are left, which Node's IPC uses: a pair of datagram sockets could write to any listener. It also refuses `io_uring`, which opens sockets unseen, and the kernel's keyring.
- **A small launcher of Spaka's starts `bwrap`**, linked statically too. It closes every file and socket Spaka's own process has open but the standard streams and Node's IPC channel: no mount nor filter takes back what a program is given already open. It then opens the filter. Being static, neither it nor `bwrap` loads a library named in the environment, which holds the website's secrets.
- **Claude's own sandbox is off.** Its shell is a stand-in that starts bash under Spaka's `bwrap`, as on Windows (ADR 0019). The stand-in is installed with the app in `/opt/Spaka`, since Claude's binary passes over a shell it cannot run and takes the real bash. It is that launcher again, under the name `bash`; what it starts is read from a file of Spaka's, written anew before each command. Spaka puts a line before the command itself, which stops it where a mark only the sandbox sets is missing: should Claude's binary take the real bash after all, nothing of the command runs. A skill cannot start a command by itself, which would pass beside that line (ADR 0010). Where the sandbox does not start, the command is refused with the reason. The shell is therefore treated as on macOS (Q221): no auto mode, Spaka grants its commands. In plan mode (Q286) it runs none, and the agent reads with its reading tools.
- **The Pi harness's bash, Antigravity's CLI and the server modules' process** run under the same `bwrap`, each with the folders it needs.
- **Where the confinement does not start, nothing runs unconfined** (Q816). Spaka tries a confined program at start-up, and again when one fails to start.

## Considered options

- **The system's `bwrap`.** It starts from Spaka on both versions, but under Ubuntu's own profile on 26.04, and what that profile allows changes with Ubuntu. Its version and its presence are not Spaka's to choose, and changing its profile would touch Flatpak and the maker's other apps.
- **Claude's own sandbox.** Anthropic keeps it up, but with the system's `bwrap` it fails on every command on Ubuntu 26.04; with Spaka's, names do not resolve and Node's `fetch` gets nowhere, and a file written in the home is accepted, then lost. It would also leave two confinements to check, since the other agents need one anyway.
- **Claude's whole binary under `bwrap`**, as Antigravity's. Its shell could then read its sign-in, which it keeps in a file.
- **Landlock**, the kernel's own way for a program to give up rights. It needs no namespace, but it only grants: hiding the home means granting every other folder by name, and what keeps a program from sockets and other processes is missing from older kernels.
- **Flatpak**, which confines the whole app and refuses it the namespaces its agents would need.
- **No confinement, in auto mode**, as ADR 0007 had it. Set aside by Q816.

## Consequences

- **Spaka on Linux has to be installed by the system's packages**, which alone can give a profile: hence the `.deb` (Q814). An AppImage or an archive would run on Ubuntu without an agent.
- The package's profile on `bwrap` lets any program of the maker's make a namespace through it. The app's own profile already does, as those of the browsers do: Ubuntu's restriction guards against flaws of the kernel, and each such app weakens it a little.
- That profile also keeps the confinement through an update: the app's own is unloaded then, and a running Spaka does not get it back. It held when installed by hand; the package's scripts have to keep it loaded too, which a real update must show.
- The project's `node_modules` (ADR 0013) is kept read-only by a mount, which follows the folder rather than its path. Spaka makes the folder before it starts a program, refuses to start one when a link stands in its place, and starts Antigravity's CLI, which lives as long as the session, again at the next message when the folder has been replaced. Until then the new folder is writable by the CLI, as it is by a command of Claude's left running in the background for as long as it lives: Spaka's own installations keep the folder, so this takes someone removing it by hand meanwhile.
- What a program sees is settled when it starts. A project opened meanwhile from outside the emptied places, or inside the program's own project, is in sight of one already running: Antigravity's CLI then starts again at its next message, and a command of Claude's left in the background keeps its view. Such a command also goes on writing in the project once the maker chooses plan mode, which refuses new ones only.
- A server module's process is not held to one executable, as it is on macOS. Node's permission model refuses it child processes.
- What the maker may read outside the hidden folders stays readable, by their groups too: a private folder on another disk, for instance.
- A project that holds another one does not see it, and cannot move the folders on the way to it. What it may do to the place of a project whose folder is gone is not prevented, as on macOS. Nor is a project known by a path through a link inside the one that holds it: its agent can remove the link, and Spaka then no longer knows the place to hide.
- A folder to hide that cannot be reached (the rights of one on the way taken away, a dead network disk) is hidden with the last folder that could be, following links. Where that one holds the system, `/` for a dead disk at `/data`, nothing is hidden: no confined program can bring the disk back. Where it is the project itself, or a folder around it that lets no one in, the project's programs are refused until it can be reached again.
- An agent whose project holds another can take the rights off the folders on the way to it: the inner project's programs, and Spaka, cannot open it until they are given back.
- A project in `/tmp` may fail to start its shell, `/tmp` being the agent's temporary folder there.
- A disk mounted while a confined program runs is seen by it, writable, where its place is not one of the emptied ones (`/media`, `/mnt` and `/run` are). Cutting that off would keep the disk from being ejected while the program runs.
- A program that needs a listening Unix socket fails: Python's `multiprocessing` with `forkserver`, its default from 3.14 on, is one (`fork` works).
- The kernel itself is the boundary, and namespaces show a confined program more of it than macOS's profile does.
- Spaka builds and ships a program under the LGPL, with its notice, and follows its security releases.
- Debian, Mint, other kernels and Antigravity's own turns were not tried. The start-up check decides for the first three.
