# @spaka/desktop

## 0.2.1-rc.2

### Patch Changes

- fix(conversation): drop the sign-in error once Claude is signed in ([#230](https://github.com/get-spaka/spaka/pull/230))

  A turn that failed because Claude was not signed in keeps its error in the conversation. It is no longer shown once Claude is signed in to, or given a key, after it.
- feat(sandbox): confine Claude and Antigravity on Linux ([#219](https://github.com/get-spaka/spaka/pull/219))

  Claude's shell runs under Spaka's bubblewrap (ADR 0025), and no longer in auto mode; Antigravity is offered on Linux, under the same one. Spaka is not published for Linux yet.
- feat(linux): update Spaka from an apt repository of its own ([#233](https://github.com/get-spaka/spaka/pull/233))

  The `.deb` registers the repository and its key when it is built with one, and Spaka says "Update ready" once the system has installed another version. Spaka is not published for Linux yet.
- feat(linux): package Spaka as a .deb, installed and checked by CI ([#231](https://github.com/get-spaka/spaka/pull/231))

  It brings the AppArmor profiles Chromium's sandbox and Spaka's need, and an update under the running app leaves them in place. electron-updater is off on Linux, where the system updates Spaka (Q815). Spaka is not published for Linux yet.
- feat(linux): say why the sandbox doesn't start and how to repair it ([#225](https://github.com/get-spaka/spaka/pull/225))

  Where Spaka's sandbox does not start, the start screen says so, the cause read from the sandbox's own words (Ubuntu's AppArmor, user namespaces turned off, missing files) and its repair, with **Check again**; in a website, a bar over the message box holds sending and opens the same explanation (Q819). A program the sandbox cannot start is refused with that reason, an export that runs a page's load included. Spaka is not published for Linux yet.
- feat(sandbox): confine the server modules and the Pi harness's shell on Linux ([#217](https://github.com/get-spaka/spaka/pull/217))

  Both run under a bubblewrap of Spaka's own (ADR 0025), tried at start-up, and neither runs where it does not start (Q816). Spaka is not published for Linux yet.
- feat(linux): keep the secrets without a keyring, encrypted with a key of Spaka's own ([#224](https://github.com/get-spaka/spaka/pull/224))

  On a Linux computer without a keyring, where Electron would encrypt with a key every computer shares, Spaka encrypts the keys and sign-ins it keeps with a key of its own, in its data and hidden from every confined program, and Settings › Accounts says that a keyring keeps them safer (Q820). Spaka is not published for Linux yet.
- feat(linux): name the desktop and its file manager, and leave the window's buttons free ([#223](https://github.com/get-spaka/spaka/pull/223))

  On Linux the interface no longer calls the system "Windows" nor its file manager "File Explorer", and its top bars keep the room the system's title bar gives the window's buttons, on either side, read from the window rather than fixed at 144 pixels. Spaka is not published for Linux yet.
- fix(skills): give the agent a skill's name, description and text only ([#220](https://github.com/get-spaka/spaka/pull/220))

  Claude gets what Spaka reads of a skill's front matter, no other field. A description on several lines, or with quotes, is read whole for every agent.
- fix(preview): show the page just opened when edit mode begins ([#222](https://github.com/get-spaka/spaka/pull/222))

  On a website with scripts, leaving visitor mode loads the page again; asked by the page itself, that cancelled the opening of another one. The checks no longer depend on the speed of the machine they run on (Q818).

## 0.2.1-rc.1

### Patch Changes

- feat(accounts): show an account that no longer works, with its fix, on the start screen and over the message box ([#161](https://github.com/get-spaka/spaka/pull/161))
- fix(agent): read google ai's quota with agy usage, not a message to the model ([#197](https://github.com/get-spaka/spaka/pull/197))
- fix(runtime): give the form alerts basecoat's style in an app, and their style in exports (Q777) ([#164](https://github.com/get-spaka/spaka/pull/164))
- feat(app): keep a log of the server process, the agent's tools and errors (Q778) ([#165](https://github.com/get-spaka/spaka/pull/165))
- fix(connectors): tie a remote connector's secrets to the address they were given for ([#209](https://github.com/get-spaka/spaka/pull/209))
- fix(connectors): keep a remote connector's sign-in with the settings it was made with ([#210](https://github.com/get-spaka/spaka/pull/210))
- fix(editing): keep an image's own corners when it is zoomed in its frame ([#167](https://github.com/get-spaka/spaka/pull/167))
- fix(git-sync): write a commit's files only inside the project's folder ([#203](https://github.com/get-spaka/spaka/pull/203))
- fix(git-sync): wait when the repository is out of reach, and read an http status only as a number of its own ([#206](https://github.com/get-spaka/spaka/pull/206))
- docs(help): explain google ai in the in-app help ([#195](https://github.com/get-spaka/spaka/pull/195))
- feat(agent): show google ai on the welcome screen and in the accounts, with the order for new websites ([#193](https://github.com/get-spaka/spaka/pull/193))
- feat(agent): offer google ai on windows, under spaka's sandbox ([#194](https://github.com/get-spaka/spaka/pull/194))
- feat(images): generate images on an openrouter key, with nano banana 2.1 and gpt image 2 (Q764, Q781) ([#176](https://github.com/get-spaka/spaka/pull/176))
- feat(agent): run the agent on an openrouter or a mistral key, with their models (Q761-Q762) ([#172](https://github.com/get-spaka/spaka/pull/172))

  The two accounts, their keys kept in the Vault and checked at no cost, the models of models.json, and the websites named by GPT-6.1 Terra on OpenRouter and Mistral Small 4 on Mistral. The screens to give the keys come in a later pull request.
- feat(agent): give each model the instructions and tools of its own family (Q765) ([#173](https://github.com/get-spaka/spaka/pull/173))

  On OpenRouter, GPT and Qwen stream their calls and get OpenAI's instructions; Gemini, Kimi and the Mistral models send a call whole and write long files in parts, as the probe measured. Changing model on one key changes them.
- docs(help): name openrouter and mistral ai in the agent's help ([#180](https://github.com/get-spaka/spaka/pull/180))
- feat(app): connect an openrouter or a mistral ai key from the welcome screen and the settings (Q782-Q784) ([#179](https://github.com/get-spaka/spaka/pull/179))
- feat(agent): search the web with openrouter's web plugin and mistral's web_search (Q763) ([#175](https://github.com/get-spaka/spaka/pull/175))
- feat(agent): offer no effort for a model that does not think, and say which models read no image ([#174](https://github.com/get-spaka/spaka/pull/174))

  Devstral 2 neither thinks nor reads images: its effort menu is left out rather than falling back to every effort, and pi-ai hands it the look's pictures and the maker's images as a line saying they were left out, as the probe showed.
- feat(theme): rename and delete a website's own palettes ([#169](https://github.com/get-spaka/spaka/pull/169))
- fix(agent): keep the searches of pi's file tools inside the project ([#204](https://github.com/get-spaka/spaka/pull/204))
- fix(agent): keep the writes of pi's file tools inside the project ([#202](https://github.com/get-spaka/spaka/pull/202))
- fix(preview): follow a link in the project only while it stays in the project ([#205](https://github.com/get-spaka/spaka/pull/205))
- perf(agent): shorten the agent's instructions and move the htmx cheat sheet into its skill ([#182](https://github.com/get-spaka/spaka/pull/182))

  The instructions keep what the agent needs before it opens a skill, each rule once: 14,097 characters for Claude instead of 21,420, about 2,500 tokens fewer on every request (docs/spikes/prompt-size.md).
- fix(runtime): read a tag to its end when a quoted attribute holds ">" ([#183](https://github.com/get-spaka/spaka/pull/183))
- fix(sandbox): close spaka's own processes to the programs it confines on windows ([#198](https://github.com/get-spaka/spaka/pull/198))
- fix(sandbox): keep the folders an agent writes in from being removed, moved or made a link ([#192](https://github.com/get-spaka/spaka/pull/192))
- fix(sandbox): keep the programs spaka confines on windows out of the maker's other programs ([#199](https://github.com/get-spaka/spaka/pull/199))
- fix(agent): keep the website's installed packages read-only for pi's and antigravity's shells on macos ([#208](https://github.com/get-spaka/spaka/pull/208))
- refactor(secrets): use safestorage's async api in place of the deprecated sync one ([#163](https://github.com/get-spaka/spaka/pull/163))

  The keys, sign-ins and tokens are read once when the app starts and written behind each change; the app waits for them before it quits. Secrets kept by earlier versions are read as they are.
- fix(preview): stop a server process that is not ready within 60 seconds ([#165](https://github.com/get-spaka/spaka/pull/165))
- fix(skills): have the agent print a visitor's text from a server module as text ([#207](https://github.com/get-spaka/spaka/pull/207))
- feat(welcome): show a welcome screen at first launch to connect an ai account ([#159](https://github.com/get-spaka/spaka/pull/159))

## 0.2.1-rc.0

### Patch Changes

- feat(templates): accept a changeset naming the template in its pull request check, in place of a new version, along with the CHANGELOG.md and package.json Changesets writes (Q758) ([#146](https://github.com/get-spaka/spaka/pull/146))

  A website or app made from a template no longer copies the name and version of the template's package.
