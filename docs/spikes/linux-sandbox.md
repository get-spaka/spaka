# Spike: a sandbox on Linux, from an installed .deb

Run on 2026-12-14 on GitHub's `ubuntu-24.04` and `ubuntu-26.04` runners, slice 0 of the [plan for Linux](../plans/linux.md) (Q814-Q817), before [ADR 0025](../adr/0025-on-linux-spakas-own-bubblewrap-confines.md). The code stays on the branch `spike/linux-sandbox`, not merged: the confinement (`app/confine.mjs`), a probe run unconfined then confined (`app/probe.sh`), Claude's real binary against a fake Messages API (`claude.mjs`), Antigravity's pinned CLI (`agy.mjs`), an update under the running app (`upgrade.mjs`) and the keyring (`keyring.mjs`). Last run: [49181334902](https://github.com/get-spaka/spaka/actions/runs/49181334902), after a review of this report found holes in the first confinement: it is the one described here.

## The question

On macOS and Windows a sandbox of Spaka's own confines the agent's shell and the server modules (ADR 0007, 0014, 0019). On Linux nothing does. The tool for it, bubblewrap, needs unprivileged user namespaces, which Ubuntu refuses to programs without an AppArmor profile that allows them. Does a `bwrap` shipped in Spaka's `.deb` get them, and does the confinement hold?

## The setting

- A small Electron 45 app made into a `.deb` by electron-builder 26.18, installed by `apt` in `/opt/Spaka`, with the AppArmor profile electron-builder writes, unchanged.
- bubblewrap 0.13.1 built from its source (sha256 checked), linked statically, in `/opt/Spaka/resources/sandbox/`.
- **Ubuntu's restriction on** (`kernel.apparmor_restrict_unprivileged_userns=1`), as a maker has it. Spaka's `e2e-linux` job turns it off.
- Every probe starts from the app, under xvfb. The project is in the home, a secret file beside it, and a process and an abstract socket of the maker's run outside.

## Does it start?

| `bwrap` started by | Ubuntu 24.04 | Ubuntu 26.04 |
|---|---|---|
| a shell, the system's `/usr/bin/bwrap` | refused | yes |
| a shell, Spaka's | refused | refused |
| **Spaka, Spaka's** | **yes** | **yes** |
| Spaka, the system's | yes | yes, under Ubuntu's own profile |

A program Spaka starts keeps Spaka's profile, and with it the right to make a namespace, since no other profile names `/opt/Spaka/resources/sandbox/bwrap`. Chromium's own sandbox holds in the installed app too: its pages run in a process space of their own, under a filter.

## Does it hold?

Each line succeeded unconfined, from the same app. The results are the same on both versions, and the same again with `bwrap` under a profile of its own (see the update below).

| | Unconfined | Spaka's `bwrap` |
|---|---|---|
| Write in the project, in the agent's temporary folder | yes | yes |
| Read the system; bash, git, python, curl, a pseudo-terminal | yes | yes |
| Electron as Node: start, a child, IPC, `fetch` over https | yes | yes |
| Write in the home, in an existing `node_modules` | yes | refused |
| Move the project's folder away | yes | refused |
| Read the secret, by its path or by a link left in the project | yes | not there |
| See, read or signal a process outside | yes | not there |
| D-Bus (session and system), `systemd-run --user`, an abstract socket, opening any Unix socket | yes | refused |
| A datagram sent to a listener outside, from a pair of sockets | yes | refused |
| The system's journal and `/var/log`, which Ubuntu's first user may read | yes | not there |
| Claude's sign-in file | yes | not there |
| Docker's socket | yes | not there |
| `io_uring`, the kernel's keyring, a new user namespace, `sudo` | yes | refused |

- **The cost**: bash starts in 4 to 7 ms confined, 3 to 4 ms bare, by the runner (median of 20).
- **A server module's process** (Electron as Node, `--permission`, Node's IPC on descriptor 3) answers in 35 to 55 ms. The filter goes on descriptor 4.
- **Killed with its parent**: nothing of a command lives on once its `bwrap` is killed, nor once the program that started `bwrap` is.
- The home is an empty folder made read-only: a file written there is refused, rather than written and lost.

## Claude

| | Claude's own sandbox, the system's `bwrap` | Claude's own sandbox, Spaka's `bwrap` | Its sandbox off, its shell Spaka's stand-in |
|---|---|---|---|
| Ubuntu 24.04 | runs | runs | runs |
| Ubuntu 26.04 | **every command fails** (`apply-seccomp: … nested userns is capability-restricted`) | runs | runs |
| Names resolved, Node's `fetch` | no | **no**: only what goes through its proxy gets out, curl does | yes |
| A write in the home | accepted, then lost | accepted, then lost | refused |
| The kernel's keyring | reachable | reachable | refused |

The last three lines were read on 24.04 for the first column. Allowing Unix sockets makes Claude's own sandbox start with the system's `bwrap` on 26.04, but then sockets and `io_uring` are open.

The stand-in is a `bash` that starts the real one under Spaka's `bwrap`. Claude's binary takes its shell from `SHELL`, when the file is named `bash`. It calls it once for the environment, once to keep a picture of the shell, then once for each command. `TMPDIR` must be the agent's temporary folder: each command ends by writing its current folder there. Its folder of shell pictures (`shell-snapshots`) must be writable, or each command becomes a login shell, whose `/etc/profile` may reset the PATH. The command cannot read Claude's sign-in, kept in a file of the same configuration folder.

**The binary passes over a shell it cannot run**, without a word the app sees, and takes the next it finds: `/bin/bash`, unconfined (read in the binary, not tried). A stand-in missing, or on a disk mounted `noexec`, would do that.

## Antigravity

The pinned CLI (1.5.28, `linux-x64`) gives its version and answers ACP's `initialize` confined, its home a folder of its own. It was not signed in, so no turn was run.

## An update under the running app

electron-builder's removal script also runs on an update: it unloads the profile, then the installation loads it again. **The running app does not get it back**, on either version: its next `bwrap` is refused (`setting up uid map: Permission denied`) until it restarts.

With a profile of its own attached to Spaka's `bwrap`, the next one starts, before and after the update. That profile was put by hand in a file of its own, which the package's scripts do not touch: the package's own way remains to be tried. Chromium's pages opened after the update keep their sandbox in both cases.

## The keyring

| | `getSelectedStorageBackend()` | `isAsyncEncryptionAvailable()` | The sealed text starts with |
|---|---|---|---|
| No keyring, desktop GNOME | `gnome_libsecret` | true | `v10` |
| No keyring, desktop KDE | `kwallet` | true | `v10` |
| No keyring, desktop unknown | `basic_text` | true | `v10` |
| GNOME Keyring unlocked, desktop GNOME | `gnome_libsecret` | true | `v11` |
| GNOME Keyring unlocked, desktop unknown | `basic_text` | true | `v11` |

`v10` is text sealed with Chromium's built-in key, the same on every computer. Neither of Electron's two questions tells it apart: Spaka has to seal a word and look at its first three bytes.

## What it asks of Spaka

- **`node_modules` read-only is a mount, and a mount follows the folder, not its path.** Missing at the start, the confined program can make it. Removed and made again while a long-lived program runs (Antigravity's CLI), the new one is writable to it. A link in its place is not mounted, so what it leads to stays writable when that is in the project. macOS's rules, by path, have none of these.
- **What stays readable is what the maker may read**, not what everybody may: the confined program keeps their groups. `/var/log` is hidden for that reason. A private folder on another disk, outside `/media`, `/mnt` and `/run`, is not.
- DNS needs the folder `/etc/resolv.conf` leads to in `/run`, read-only. Its sockets stay closed by the filter.

## Not tried

- Debian 13, Linux Mint, and Ubuntu 24.04's first kernel (6.8): both runners have a 7.0 kernel.
- A real desktop: Wayland, GNOME, KDE, KWallet.
- Antigravity's turns, its terminal included (a pseudo-terminal opens under the same confinement, with Python); Claude with a real model.
- A home outside `/home`.
- Ways out through a flaw of the kernel: namespaces open more of it to a confined program than macOS's sandbox does.
