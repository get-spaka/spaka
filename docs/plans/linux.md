# Spaka on Linux

Plan for the issue [get-spaka/spaka#200](https://github.com/get-spaka/spaka/issues/200), "Build and distribute Spaka on Linux". Decisions Q814-Q820 (`docs/v2.0-decisions.md`, section "Linux").

## Status (2026-12-27): slices 0 to 3 merged, the server modules and every agent confined on Linux, the app at home there (Q819, Q820); the `.deb`, installed and checked by CI; slice 5, the apt repository and the release, in review

| Slice | Done | Commits |
|---|---|---|
| 0. The spike: the confinement on real Ubuntu runners | 2026-12-14 | branch `spike/linux-sandbox` (not merged), [report](../spikes/linux-sandbox.md), [ADR 0025](../adr/0025-on-linux-spakas-own-bubblewrap-confines.md) |
| 1. The sandbox, for the server modules and the Pi harness | 2026-12-14 | #217 (8e49249b) |
| 2. Claude and Antigravity under it | 2026-12-15 | #219 (44b5b5d1), with the skills fix #220 (6458ebe8) |
| 3. The app at home on Linux: window, words, keyring | 2026-12-16 | #223 (bddd88df), #224 (cb3cfd47), #225 (3614c27b) |
| 4. The .deb, installed and checked by CI | 2026-12-27 | #231 (55c44ad1) |
| 5. The apt repository and the release | in review; the key, the bucket and the secrets are Matt's | |
| 6. The site, the help, the agent's own help (merged after 0.3.0) | | |
| 7. The candidates, the real tries, 0.3.0 | | |

## What Matt chose (2026-12-12)

- **Q814**: a `.deb` alone for the first version: Ubuntu 24.04 and later, Debian 13, Linux Mint 22.
- **Q815**: updates come from an apt repository of Spaka's own, signed, on R2. The app installs nothing itself.
- **Q816**: where the sandbox does not start, no agent and no server modules. Spaka says so and how to repair it; editing by hand stays.
- **Q817**: without a keyring, the keys and sign-ins Spaka keeps stay in memory until it quits, never written, and Spaka says so. **Replaced by Q820** (2026-12-15): they are written all the same, encrypted with a key of Spaka's own in its data, and Settings › Accounts says that a keyring protects them better. Two sign-ins are not Spaka's to keep: Claude's and Antigravity's programs write their own in a file of Spaka's data, keyring or not. Spaka's words must not promise otherwise.

Taken as defaults, to object to when reading this plan:

- **x64 only**, as on Windows. Claude's binary, pnpm and Antigravity exist for arm64 too: it can follow.
- **Labelled beta**, as decided for Linux from the start.
- **In 0.3.0, after 0.2.1.** 0.2.1 is in its candidates and its notes say that Spaka does not run on Linux yet. Until it is out, Q813 refuses a `minor` changeset. Slices 0 to 2 can be built before that; nothing that shows Linux to makers (slices 5 to 7) goes out earlier.

## What exists today

Much already runs. CI plays the whole-app checks on Linux for each pull request, in eight shards under xvfb (Q753), from a development build.

| Part | State on Linux |
|---|---|
| The interface, the preview, the exports | Run in CI under xvfb; never seen on a real desktop |
| pnpm, Antigravity's CLI | Their `linux-x64` files are already pinned (`pnpm.json`, `antigravity-cli.json`) |
| Claude's shell | Unconfined, in auto mode (`confinement.ts`: `SANDBOX_HOLDS` is macOS and Windows) |
| The Pi harness's shell | None (`pi/session.ts`, `shell()`) |
| Antigravity | Not offered (`index.ts`, `available`) |
| Server modules | Node's `--permission` alone, which ADR 0014 says is no protection against hostile code |
| Window | Windows' title bar, but the room for its buttons (`platform-win`) is not kept |
| Words | Linux is called "Windows", its file manager "File Explorer" (`shared/system.ts`) |
| Secrets | Without a keyring, Electron encrypts with a publicly known key and says nothing |
| Package, release, update, site | Nothing; the site says "Not yet" |

So the work is mostly the sandbox, then the package. **Nothing is distributed before the sandbox holds.**

## Technical choices

### The sandbox: bubblewrap, shipped with Spaka

Bubblewrap (`bwrap`) is what Flatpak, Codex and Claude's own sandbox use. It needs no administrator at run time, but it needs unprivileged user namespaces, which Ubuntu restricts:

- **Ubuntu 24.04**: `bwrap` is refused to ordinary apps.
- **Ubuntu 25.04 and later**: it works, under an AppArmor profile that forbids a second namespace inside. Claude's own sandbox needs one, and fails there ([anthropics/claude-code#43454](https://github.com/anthropics/claude-code/issues/43454)).

electron-builder's `.deb` already installs an AppArmor profile for `/opt/Spaka/spaka`, which lets it create user namespaces. A program Spaka starts from `/opt/Spaka` keeps that right, since no other profile attaches to its path: slice 0 showed it on both versions. Hence:

- Spaka ships **its own `bwrap`** in `/opt/Spaka/resources/sandbox/`, built from a pinned source release (sha256 checked), with its LGPL notice.
- The package also gives that `bwrap` a profile of its own (`appArmorProfile`, whose file can hold both): the running app loses its profile during an update, and this one keeps the sandbox working.
- Spaka never touches the profile of `/usr/bin/bwrap`, which other apps rely on.
- **Claude's own sandbox is off**, its shell a stand-in that starts bash under Spaka's `bwrap`, as on Windows. The stand-in is installed in `/opt/Spaka`, never written in Spaka's data: Claude's binary passes over a shell it cannot run, and would take the real bash, unconfined. Slice 0 found Claude's own failing on every command on Ubuntu 26.04 with the system's `bwrap`, and names not resolved inside it with Spaka's. The package needs no `socat`.

**What a confined program sees**

- The system read-only (`--ro-bind / /`), with a `/proc`, a `/dev` and a process space of its own.
- Empty folders in place of the maker's home, `/root`, `/media`, `/mnt`, `/run`, `/var/log`, `/tmp`, the crash dumps and the mail. Back over them: the project and the agent's temporary folder, writable; the app, the `node` launcher, the skills and `hosts`, read-only; the project's `node_modules`, read-only (ADR 0013); the files DNS needs from `/run`.
- The network, open, as elsewhere.
- **No Unix sockets**, by a seccomp filter on `socket()`, and on the ways around it: `io_uring`, which opens sockets unseen, and the 32-bit and x32 calls. With D-Bus or the systemd user socket in reach, a confined program asks the session to run a command outside. Hiding `/run` is not enough: abstract sockets go through the open network. `socketpair`, which Node's IPC uses, stays for connected pairs, not for datagrams, which go to any listener.
- No further user namespace, no privilege, and it dies with Spaka.

**One seam.** Windows already has `Confine` (`agent/windows-sandbox.ts`): a program, its arguments and the folders it needs go in, the command to start comes out. Linux gives a second implementation, `agent/linux-sandbox.ts`. The places that branch on the system (`pi/shell.ts`, `acp/spawn.ts`, `preview/server-process.ts`) take a `Confine` when given one. `sandboxAvailable`, which meant "macOS", is now `seatbeltAvailable`. A command is still a program and its arguments: a small static launcher (`native/linux-sandbox/launch.c`) closes what Spaka's process has open, opens the filter, then becomes `bwrap`.

**The check at start-up (Q816).** Spaka runs a real confined command: write inside, fail to write and read outside, fail to open a Unix socket. For Claude, the check goes through the shell its binary really uses, and no command is granted before it passed. Finding the file is not enough, since on Ubuntu the program is there and refused. The result is kept for the session, and a check that failed is run again before the next program (slice 1). Slice 3's screen adds "Check again" (Q819). A check that held is kept for the session: an update under the running app that unloads the profile would make every program fail with `bwrap`'s own words, with no screen. Slice 4 keeps that from happening (the profile of Spaka's `bwrap`, and nothing unloaded during an upgrade) rather than checking again at each failure, and its CI job runs a command after an update with the app open.

**A folder that does not exist yet.** macOS's rules go by path; a mount covers only what is there when the program starts. Antigravity's CLI lives as long as the session: started before the first `add_package`, it could write the new `node_modules` (ADR 0013). Slice 0 confirmed it. And a mount follows the folder, not its path: removed and made again while the CLI runs, the new folder is writable. Spaka makes the folder before it starts any confined program, refuses to start one when a link stands in its place and says why, and starts the CLI again when the folder has been replaced (its inode changed).

**Files Spaka reads back.** `brain-file.ts` refuses a link at any step of the path on macOS, and only at the last step on Linux, which was accepted because Antigravity is not offered there. Before it is, they are read without following any link (`openat2` with `RESOLVE_NO_SYMLINKS`, or through a confined program, as on Windows). The same for `packages/runtime/src/node.ts`.

**Known differences from macOS**, to write in the ADR: a server module's process cannot be held to one executable by bubblewrap (Node's `--permission` already refuses child processes), and what the maker may read outside the hidden folders stays readable, by their groups too.

**Set aside**: Landlock alone (no namespace needed, but it only grants, and Ubuntu 24.04's first kernel covers neither signals nor sockets); Flatpak (refuses nested namespaces); the system's `bwrap` (the two cases above).

### Updates (Q815)

- The package writes Spaka's public key in `/usr/share/keyrings` and its source in `/etc/apt/sources.list.d/spaka.sources`. Removing the package removes both.
- The repository is static files on R2, at `apt.spaka.app`: the packages and their index, signed. Two suites: `stable`, and `candidate`, which gets the `-rc` versions **and** the stable ones, so that a tester is not left on the last candidate. A package registers `candidate` when its own version is one, `stable` otherwise.
- electron-updater is switched off on Linux: it would see the `.deb` and ask for a password.
- apt can replace the app while it runs. Spaka watches its installed version and then shows the existing "Update ready", whose Restart only restarts (Q378). No new screen. The version is the one `dpkg` gives, `0.3.0~rc.1` read as `0.3.0-rc.1` (changed in slice 5: the app's own files change before the package is whole, and a restart then would open half an update).
- **The update must not break the running app's sandbox.** electron-builder's removal script also runs on an upgrade: it unloads the AppArmor profile, and the running Spaka does not get it back (slice 0), so that its next shell command is refused until a restart. The profile of Spaka's `bwrap` avoids it, and Spaka's own script unloads nothing during an upgrade.

## Slices

Each is a pull request on `main`, with its changeset and its reviewer (Q779). Slices 1 and 2 form a stack; 3 can go in parallel with them.

### 0. The spike (done, [report](../spikes/linux-sandbox.md))

On GitHub's `ubuntu-24.04` runner, and on `ubuntu-26.04`. **The namespace restriction stays on**, where `e2e-linux` turns it off today. A throwaway `.deb` installs an app, its profile and `bwrap` in `/opt/Spaka`. Questions:

1. Does `bwrap` from `/opt/Spaka`, started by the app, get its namespaces on both versions?
2. Do Electron run as Node, its IPC, bash, git and Node's `fetch` work inside? What does starting cost?
3. Do the refusals hold: the home, another process's memory, D-Bus, `systemd-run --user`, an abstract socket?
4. **Claude**: its own sandbox with Spaka's `bwrap` first on the PATH, or its sandbox off and its shell started through Spaka's, as on Windows? The second gives one confinement to all agents; the first is Anthropic's, with a hole if Unix sockets have to be allowed. Tried with the real binary against a fake API, as `claude-windows.test.ts` does.
5. Does Antigravity's CLI run confined, its pseudo-terminal included?

6. Does the running app keep its sandbox while `apt` upgrades the package?
7. Without a keyring, what does Electron's asynchronous encryption return, and how can Spaka tell? `getSelectedStorageBackend()` goes by the desktop's name, not by whether a keyring answers.

Ends with a report in `docs/spikes/linux-sandbox.md` and an ADR that amends 0007 and 0014. **If question 1 fails both ways, the plan stops there and comes back to Matt.**

### 1. The sandbox, the server modules, the Pi harness

- `scripts/build-sandbox.mjs` builds `bwrap` and the filter on Linux too, cached in CI as the Windows launcher is.
- `agent/linux-sandbox.ts`: the arguments, the start-up check. Tests on Linux only, after `windows-sandbox.test.ts`: each refusal and each allowance above, datagrams included, a `node_modules` missing, replaced or made a link, a project reached by a link, a home outside `/home`.
- The server modules and the Pi harness's bash go through it. `server-process.test.ts` and `agent-pi-replay.e2e.ts` stop skipping Linux.
- These are unit tests, run by CI's `test` job, where a `bwrap` in the checkout has no profile: the job gives it one, the package's, and leaves the restriction on. `scripts/linux-e2e.sh` lets the container create namespaces.

### 2. Claude and Antigravity

- Claude's shell through the stand-in (`SHELL`, a file named `bash`), `TMPDIR` the agent's temporary folder, its `shell-snapshots` folder writable but not its sign-in, its own sandbox off. A stand-in that cannot run refuses the turn: a test takes it away. `SANDBOX_HOLDS` takes Linux: no more auto mode, commands granted as on macOS (Q221). A test with the real binary.
- Antigravity offered on Linux, under the same sandbox, its home readable by it alone, once its files are read back without following a link. A real turn that runs its terminal, which slice 0 did not try. `agent-antigravity`, `welcome` and `screens-sheet` stop skipping Linux.

### 3. The app at home on Linux

- **Visual proposals first** (AGENTS.md), two screens: the sandbox does not start, with what to do (Q816); no keyring (Q817). Matt picked on 2026-12-15, in the artifact "Spaka on Linux: sandbox and keyring": the whole start screen, and a bar in a website that opens it (Q819); the keys kept in a file all the same, with a note in Settings › Accounts (Q820).
- The agent and the server modules refused without the sandbox, each with its reason; editing by hand, the theme and the export of a website without server modules still work. A static export runs each page's `load` (Q503): refused too, with that reason, when a page has one.
- Where no keyring answers, the vault (`index.ts`) encrypts with a key of Spaka's own: 32 random bytes in a file of its data, mode 0600, under every confined program's hidden home. Electron's own answers do not tell: Spaka seals a word at start-up, and one that begins with `v10` was sealed with the key everybody has (slice 0). A file sealed either way is read by its first bytes, so that a keyring installed later takes the next writes. Every secret goes through the vault (`sealed.ts`, `git-sync.ts` included).
- The window's buttons: on Linux the desktop puts them left or right. The room is read from `env(titlebar-area-*)` rather than fixed at 144 pixels.
- `SYSTEM_NAME` and `FILE_MANAGER` for Linux, in the interface and the menus.

### 4. The .deb

- `build.linux` in `apps/desktop/package.json`: target `deb`, x64, package and executable `spaka`, icon, category, maintainer `spaka-team@proton.me`. Scripts `dist:linux` and `package:linux`. The package is named `spaka` explicitly, by `build.deb.packageName` (electron-builder's schema refuses it under `build.linux`): slice 3's sandbox help tells makers to run `sudo apt install --reinstall spaka` (`REINSTALL` in `SandboxPanel.tsx`), and by default electron-builder takes `Spaka`, the product's name, and leaves its case to fpm. Its `depends`, if set, replaces electron-builder's own list (GTK, NSS, libsecret…): the whole list is then written out.
- The removal script starts from electron-builder's, to keep its AppArmor part, and undoes nothing on an upgrade; the installation script is electron-builder's own. `scripts/deb.test.ts` fails if electron-builder's versions change under us.
- **The key and the source are left to slice 5** (2026-12-27): neither the key nor `apt.spaka.app` exists yet, and a source that answers nothing makes every `apt update` of the maker's complain. The installation script becomes Spaka's own then.
- electron-updater is off on Linux from this slice on; "Update ready" when apt has replaced the app comes with slice 5, which brings the updates.
- `depends` is written out: electron-builder's list lacks `libgbm1` and `libasound2`, which Electron loads, and a system without them does not start the app.
- **A CI job that installs the `.deb`** on Ubuntu 24.04 and 26.04, the restriction left on, checks that `dpkg` knows it by the name `REINSTALL` gives, then runs `packaged.e2e.ts` from `/opt/Spaka`: Chromium's sandbox on, slice 0's whole probe under the profile the package gives `bwrap`, a server module and a shell command confined, then an update by `apt` with the app open and a command run after it, then a clean removal. Linux's runners being cheap, on each pull request that changes the app.

### 5. The apt repository and the release

- A script makes the repository's index from the `.deb` files and signs it; tested by `apt` in a container, with a wrong signature refused.
- `release.yml`: `ubuntu-24.04` joins the build, the `.deb` joins the draft release and the list of required files. Once the release is published, a job sends the package and the index to R2, the index last, so that an interrupted run never announces a missing file.
- As built: `scripts/apt-repository.ts`, run by the job `apt` of `release.yml`. A suite announces its latest version alone, and an older one sent again does not take its place. The signature is checked with the public key the package carries before anything is sent.
- **The public key turns Linux on.** `release.yml` builds the `.deb` only when `apps/desktop/build/linux/apt-key.asc` is in the repository, so that 0.2.1 goes out without Linux; a `.deb` built without it registers no source.
- The package leaves a source already there as it is, so that one turned off stays off, and puts its key in place again at each update, which is how a next key reaches the installed ones.
- The index has no end date (`Valid-Until`): it would need signing again between releases. Someone who controls the network can therefore hide an update, not forge one.
- `deb.e2e.ts` updates the installed app from a repository in a folder, signed with a key of its own, then presses Restart. The real bucket is tried with 0.3.0's first candidate (slice 7).
- **Left to Matt**, with the steps written in `docs/releasing.md`: create the GPG key and keep a copy offline, create the R2 bucket, its domain `apt.spaka.app` and its token, and enter the secrets in the `release` environment. Claude never reads them.

### 6. The site and the help

- `apps/site/src/lib/release.ts` reads the `.deb`; the Download button and the download page gain Linux. Visual proposals for the card.
- In English and French: install, FAQ, security, privacy; `README.md`; the `spaka-help` skill, which tells makers that Linux does not exist. The blog's posts keep their date's facts.
- 0.3.0's notes, in the voice of `VOICE.md`.
- The site goes online at each push to `main`: this pull request is merged only once 0.3.0 is published, or the help would describe a download that does not exist.

### 7. The candidates and 0.3.0

- `0.3.0-rc.0`, installed from its page, then `rc.1` through apt, from the `candidate` suite.
- **A real try**, which CI cannot replace: an x64 PC or virtual machine, Ubuntu 24.04 and 26.04 on GNOME, Wayland. Install, connect an account, make a website and an app, publish, update. On KDE (Debian 13): the sandbox, the keyring and the window's buttons. Linux Mint 22: the sandbox.
- Ubuntu's move from one version to the next, 24.04 to 26.04, is thought to turn off the sources that are not Ubuntu's (`Enabled: no`), and Spaka leaves such a source as it is: see whether its updates stop there, and say in the help how to turn them on again.
- Then `0.3.0`, the issue closed, "Not verified yet" brought up to date.

## The risks

| Risk | What we do |
|---|---|
| Another distribution, or an older kernel, refuses Spaka's `bwrap` | The start-up check; Debian 13 and Mint tried in slice 7 |
| Claude's binary stops taking its shell from `SHELL` with an SDK update | The test with the real binary runs in CI, and fails when a command is not confined |
| The signing key is lost or leaks | Offline copy; `docs/releasing.md` says how to replace it |
| A hardened kernel or another distribution | Spaka refuses cleanly (Q816), never unconfined |

## Not in this plan

Fedora and other `.rpm` systems, AppImage, Flatpak, Snap, arm64, filtering the network.
