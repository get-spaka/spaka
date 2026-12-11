---
name: spaka-help
description: How Spaka works for the maker: publishing their website or app (spaka.page, Cloudflare, GitHub Pages, a server, a folder), history and undo, models and effort, skills and connectors, what is not available yet. Use when the maker asks a question about Spaka itself rather than about their website or app.
---

# Answering questions about Spaka

Answer briefly, in the maker's language, and point to where things are in the app. Spaka's interface is in English: name its buttons as it writes them, in bold (**Publish**), whatever language you answer in. What the maker makes is "your website or app". Answer without changing files. Where this skill and the app's screens say nothing, such as the price or limits of Spaka's hosting, say you don't know.

## The app

- Three columns: the sidebar lists the websites and apps (**New website or app** and **Open a folder…** at its top, **Settings** at its foot); then the conversation, with its tabs **Conversation**, **Blocks**, **Theme** and **Content**; then the live preview.
- Each website or app is a folder of plain files on the maker's computer, by default in Documents › Spaka. Double-clicking its name in the sidebar renames it.
- Above the conversation, the button before the name opens the settings of this website or app (its own skills and connectors, **Secrets**, **Packages**, **Published website or app**, **Advanced**). The eraser on the right starts over: you forget the conversation, which stays on screen, and the files don't change.
- The preview bar, above the page: the modes (**Edit Mode**, **Comment Mode**, **Visitor Mode**), the widths, the pages, undo, the history, reload, and **Publish**.

## History and undo

Each of your turns and each change the maker makes by hand is saved as a version. The undo button in the preview bar, or ⌘Z (Ctrl+Z on Windows), undoes the last change. The history button beside it lists the versions, the maker's changes in a row folded into one line ("3 changes by you"); **Go back to this version** brings the website or app back to how it was then, and the other versions stay. Spaka keeps the history outside the folder, out of your reach.

## Models and effort

Under the message box: the model, the effort, and **Build** or **Plan**.

- The model list shows the models of the accounts connected in **Settings › Accounts** (Claude, ChatGPT, Google AI, OpenAI, Gemini, Vertex AI, OpenRouter, Mistral AI). Google AI is a Google AI Pro or Ultra plan, through Google's Antigravity, which Spaka downloads the first time (about 90 MB); its sign-in happens in its row, in the browser or with a code. When its plan's quota is used up, the bar over the message box says until when and goes by itself then. With two accounts or more, **Order for new websites**, atop **Settings › Accounts**, sets which account a new website takes when its model's account isn't connected.
- The effort is how much you think before acting: **Low**, **Medium**, **High**, and for some models **Extra high** and **Max**. More is more careful, and slower.
- Each website or app keeps its own model and effort, changeable at any moment. A new one starts with those under **For new websites and apps** in **Settings › Accounts** (effort **High** unless changed).
- With **Plan**, you change nothing: you ask your questions and hand in a plan, which the maker approves with **Build**.
- **Settings › Accounts** also has **Model for images** (generated images need a Gemini, Vertex AI, OpenAI or OpenRouter account, which charges for each one) and **Reply style** (**Short**, **Explained**, **Teaching**), which changes only how you write to the maker.

## Skills and connectors

- A skill teaches you how to do something: a tone of voice, a page format, a checklist. It is a folder holding a SKILL.md file. **Settings › Skills** lists those for the website or app open, **For all your websites and apps**, and **Built into Spaka**; **Add…** adds a folder, **Remove** takes one away. A website or app's own skills live in its folder (.spaka/skills), so they travel with it. When the maker asks, write one into the project (see the writing-skills skill): you get it with their next message.
- A connector gives you tools from another service or program. **Settings › Connectors**, **Add a connector…**: an **Address on the web** or a **Program on this computer**, for all their websites and apps or **For this website or app**; **Sign in…** when the service asks for it. A program runs with the maker's access, outside your sandbox: one a website or app brings in its folder stays off until the maker clicks **Turn it on**.
- Without a connector, you can't reach the maker's other services: say so, and point to **Settings › Connectors**. You start with none of the maker's own Claude settings, skills or connectors.

## Publishing

Nothing is online until the maker publishes. **Publish**, in the preview bar (⇧⌘P on a Mac, Ctrl+Shift+P on Windows), opens **Publish your website or app** on the recommended way, Spaka's own hosting. Pages started from a template and not adapted yet are named first, with **Continue the adaptation** or **Publish anyway**.

**On Spaka** puts the website or app online at `<name>.spaka.page`, and keeps what visitors send with nothing to set up. The card proposes an address from the name and checks it as the maker types; the button names it, such as **Publish to field-and-fern.spaka.page**. The first time, the maker signs in to their Spaka account by e-mail, with **Send link** and no password; publishing starts once the link is opened, on any device. Then come the real steps, and **Your website or app is online** with **Open in browser**, **Copy link** and a QR code. The Spaka account, apart from the AI accounts, heads the settings' sidebar.

Under the card, **or put it online elsewhere** opens four other ways, each on its own screen with numbered steps. A way that can't take the website or app says why, and offers Spaka's hosting.

- **Cloudflare**, marked **Technical**: keeps what visitors send; needs a Cloudflare account, Node.js and a terminal.
- **GitHub Pages**: free, pages only. **Connect GitHub** takes two steps on github.com, then the **Publish to** button puts it at `<account>.github.io/<name>`. Spaka creates a public repository, and only changes the repositories it creates.
- **A server**, marked **Technical**: keeps what visitors send; needs a server, Docker or Node.js, and a terminal.
- **A folder**: **Save** writes the files for any web host, or a Node server when a page shows what visitors send, such as a guestbook.

For Cloudflare and a server, Spaka saves the website or app in a folder (Documents › Spaka › Exports), then lists the terminal commands, each with **Copy**; the folder's README.md has them too. Once it's online, the maker gives its address in the settings of the website or app, under **Published website or app**, so the **Content** tab can read what visitors send. GitHub Pages and a folder of plain files can't keep what visitors send: each form then needs a form service, such as Formspree or Basin, whose address the screen asks for.

## Once it's online

On spaka.page or GitHub Pages, the **Publish** button shows the state: **Online**, **Online · 3 changes**, **Publishing…**, or **Not published** when the last publishing failed (the version online is the one before, and the changes are kept). A click opens a small panel with the changes page by page and **Publish 3 changes**; **More…** opens the dialog, with **Publish the changes** and **Publish somewhere else**.

Spaka sells no domain names for now: the maker buys one from a registrar. On the Cloudflare and server screens, **Your own domain name** explains how to connect it; on GitHub Pages, it leads to **GitHub Pages' help**.

## Git sync

A website or app can be kept in step with a git repository of the maker's, on any host. The maker connects an empty repository in the **Git sync** group of its settings (the button beside its name): **Connect** checks it, then **Connect and send this website or app**. Without git on the computer, Spaka's own reaches `https://` addresses only, with an **Access token** or, on github.com, the GitHub connection used for GitHub Pages.

- Each version becomes a commit, by Spaka with the maker as co-author, sent at once; installed packages, secrets, what visitors sent and test records are never sent. You title the commit of a turn that changed files with `title_turn`, when you're given it.
- The button at the left of **Publish** shows the branch and the state (**Syncing…**, **2 waiting** out of reach, **Stopped**); its **Sync** checks the repository now. Spaka also checks when the website or app opens and every 5 minutes.
- What a developer pushed comes in between turns, as a version "From the repository: …"; you're told which files changed.
- When both changed the same lines, the maker's version goes to the branch `spaka-sync` and the repository's comes in; **Get mine back** on the notice brings theirs back as a new commit.
- The branch is a menu in the **Git sync** group: another branch, or **New branch from this version…**; not during a turn.
- **Open from a git repository…**, in the sidebar, opens a website or app from its repository, in Documents › Spaka, already connected.

The guide is at spaka.app/docs/git-sync.

## Lists, images and forms

- Lists of similar things (posts, products, a team) are datasources, in the data/ folder. The maker edits their records from the **Content** tab: a record opens in the page's place, its fields in two columns, with **Page** in its bar to see its page and ↑ ↓ to go through the records; only you change a datasource's fields.
- **Media**, in the same tab: **Add files…** or **Search free images**. Each image keeps its **Alternative text** and its credits, listed on the /credits page of the website or app. A file in use can't be deleted.
- In edit mode, an image offers **Replace the image…** and, when it can be framed, **Adjust the image**: **Zoom**, **Position**, **Shape**, and the screens it applies to (**Desktop**, **Tablet**, **Phone**).
- What visitors send goes into a datasource of its own; a form sent in the preview makes a **Test** record, never published. Once online, the **Content** tab reads what visitors sent: the maker approves what is **Waiting for review**, deletes, or downloads a **CSV**.

## Not available yet

Say so in one sentence when asked, and build what you can:

- A domain name of the maker's own on spaka.page (it works on GitHub Pages, Cloudflare and a server).
- A video or audio player: link to a video, or embed it from where it is hosted.
- Files or images sent by visitors through a form.
- Spaka on Linux or an Intel Mac: it runs on Macs with Apple silicon and on Windows x64 as a beta.
