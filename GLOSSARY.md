# Spaka

Spaka is an open-source desktop app for building websites and web apps by chatting with an AI agent and editing the result visually.

## Language

### People

**Maker**:
The person using Spaka to build a project.
_Avoid_: User (ambiguous with visitor), customer

**Visitor**:
A person browsing or using a published project.
_Avoid_: End user, user

### Building

**Project**:
A single website or web app being built in Spaka, embodied as one folder of plain files on the maker's disk. That folder is the project's sole source of truth.
In the texts people read, a project is "your website or app" (« votre site ou votre app »); "website" alone names only what is one, such as a template or Spaka's own site (Q622).
_Avoid_: Workspace, site (when meaning the whole unit of work)

**Agent**:
The AI coding agent that edits a project on the maker's behalf, running under the maker's own AI subscription or API key.
_Avoid_: Assistant, bot, Upsie

**Skill**:
A set of instructions, sometimes with scripts, that the agent picks up when a task calls for it. A skill ships with Spaka, or is added by the maker either for all their projects or for one project, of which it is then a part.
_Avoid_: Plugin, extension, prompt

**Connector**:
A link to an outside service or to a program that gives the agent tools it does not have by itself. The maker adds a connector for all their projects or for one project.
_Avoid_: MCP server, integration, plugin

**Effort**:
How much the agent thinks before it acts on a message. The maker sets it for a project and can change it at any moment of the conversation.
_Avoid_: Thinking mode, reasoning level

**Preview**:
The live rendering of a project inside the app, where the maker watches the agent work and edits visually.
_Avoid_: Canvas, iframe

**Comment**:
A note the maker pins on an element of the preview for the agent. The maker writes several, then sends them together as one message of the conversation.
_Avoid_: Annotation, selection, pin

**Visitor view**:
The preview behaving as the published project will for a visitor: links, buttons and fragments work, and nothing is selected or edited.
_Avoid_: Play mode, live mode

**Conversation**:
The single, continuous exchange between the maker and the agent about a project.
_Avoid_: Session, thread, chat

**Question**:
A choice the agent puts to the maker in the conversation, with the answers it offers and the one it recommends. The agent waits for the answer, which the maker may also give in their own words or skip.
_Avoid_: Prompt, dialog, questionnaire, permission

**Plan mode**:
The way of working in which the agent changes nothing in the project: it reads, asks its questions and hands in a plan of what it will build, which the maker approves before anything is written. Building is the other way, and the usual one.
_Avoid_: Draft mode, design step, mock-up

**Tour**:
The five bubbles that show a maker, once their first website is built, how to change it: in words, in the page, with blocks, with the theme, and how to publish it.
_Avoid_: Onboarding, walkthrough, tutorial

**Snapshot**:
A saved state of a project that the maker can return to. One is taken after every agent turn and every manual edit, and together they form the project's history.
_Avoid_: Checkpoint, version, commit

**Git sync**:
A project kept in step, both ways, with a git repository the maker gives by its address and that was empty at first: the project's changes go to one branch of that repository, and what is pushed to that branch comes back into the project. It is not the project's history, which stays in Spaka; a commit is what git makes of a change, not a snapshot.
_Avoid_: Repo, remote, GitHub sync, backup, export

### What a project is made of

**Page**:
An addressable HTML document of a project.
_Avoid_: Route, screen

**Section**:
One of the top-level parts a page is divided into, from top to bottom. The maker can reorder a page's sections.
_Avoid_: Row, band; block (a block is what the gallery offers, a section is what a page contains)

**Shared part**:
A piece of page, such as a header or a footer, that several pages include. Changing it changes every page that includes it.
_Avoid_: Partial, include, layout, component

**Fragment**:
A piece of HTML served on its own to update part of a page.
_Avoid_: Partial, snippet

**Datasource**:
A named, typed collection of records that a project's pages can display. A datasource is either **authored** (the maker writes its records, which are part of the project) or **collected** (visitors submit its records through forms, and they stay where the project is published).
_Avoid_: Table, collection, database, CMS

**Record**:
One entry of a datasource.
_Avoid_: Row, item, entry

**Definition**:
The description of a datasource: its fields, the kind of each, which one is the record's long text, and the order its records are listed in.
_Avoid_: Schema, model, type

**Record page**:
A page the project has once per record of a datasource, at an address made from the record's id, all drawn by the same page template.
_Avoid_: Detail page, dynamic route, slug page

**Stand-in record**:
A record shown in the preview while a datasource has no complete record yet, so that the page's layout appears; it disappears when the real records arrive and is never written to the project.
_Avoid_: Placeholder, sample data

**Test record**:
A record of a collected datasource that exists only in the preview, written by the agent or by trying a form there. Test records are never published.
_Avoid_: Sample data, seed (a seed fills SQL tables), fixture

**Maker's field**:
A field of a collected datasource that its form never shows, saying where a record stands: a status, a time, a reply. Its definition marks it `private: true`. The maker changes it in the Content tab, where it is marked "Not on the form", and the site's server modules change it too, as they can change what the visitor wrote (Q651).
_Avoid_: Admin field, internal field, metadata

**Private link**:
The address that lets a visitor see, move or cancel what they sent, without an account. It carries a random token, and is shown once they send it and e-mailed to them.
_Avoid_: Magic link, edit link, token URL

**Media**:
An image or other file that a project's pages display or link to.
_Avoid_: Asset, upload

**Credits**:
The author, licence and source of a media file taken from an open collection, kept with the file and listed on the site when its licence asks for it.
_Avoid_: Attribution, copyright notice

**Package**:
Code published by others that a project uses, in its pages or on its server, added by the agent through Spaka, which checks it first, and installed into the project.
_Avoid_: Dependency, npm module, plugin (a plugin is one kind of package)

**Plugin**:
A package that describes itself to Spaka: what it gives a website, such as sending e-mail, the secrets it needs and what the agent should know. Published by Spaka under `@get-spaka`, later by others. It extends what a website can do, never the app.
_Avoid_: Extension, add-on, integration

**Plugin setting**:
A value a plugin asks the maker for that is not secret, such as the address its e-mails come from. Kept in the website's folder; its server modules read it beside the secrets.
_Avoid_: Option, config, environment variable

**Plugin setup**:
What a plugin does from the maker's computer so that it works, such as setting up the website's domain at an e-mail service and its DNS records. The plugin's page in the website's settings says where it stands.
_Avoid_: Onboarding, installation, configuration

**Server module**:
A file of a project's own code that runs on the server rather than in the visitor's browser: it gives data to pages and fragments, answers forms, and answers other services' calls such as a payment confirmation. The pages' HTML stays in their templates.
_Avoid_: Handler, endpoint, backend, serverless function

**Scheduled task**:
What a server module does on its own at set times, with no visitor asking: a reminder the day before, the announcement of a chosen date.
_Avoid_: Cron job, background job, worker

**Seed**:
SQL that fills a site's own tables with examples in the preview, and for an app template's tests, so that an app opens in working order. Never published.
_Avoid_: Sample data, fixture, test record (a test record is a collected datasource's)

**Theme**:
The set of named design values (colours, fonts, radii, spacing…) that gives a project its look. A small core of values exists in every project, so palettes and blocks carry over from one project to another; beyond that core a project may declare as many values as it needs. Every styling choice in a project draws from the theme, so changing it restyles the whole project.
_Avoid_: Design system, style, skin

**Palette**:
The colour values of a theme. A project with one mode has one palette; a project with Light & dark has two, a light one and a dark one, sharing the theme's other values. The palettes the agent makes for a project are kept as that project's palettes, with its Site's own palette, and offered to no other project.
_Avoid_: Colour scheme, mode (a mode is which palette a visitor sees)

**Mode**:
Light or dark: which of a project's palettes a visitor sees. A project has **One mode** or **Light & dark**; with Light & dark, the visitor gets their device's mode, or the one they chose with a switch or a menu, which their browser keeps.
_Avoid_: Theme (the theme holds both modes), appearance (Spaka's own interface setting), colour scheme

**Block**:
A ready-made piece of a page (a hero, a pricing table, a form bound to a datasource…) that is copied from the gallery into a project, where it becomes a shared part, and from then on belongs to that project. A block that lists things brings its datasource with it, with sample records.
_Avoid_: Component, brick, widget

**Collection**:
A datasource of things the site has whatever page shows them (team members, posts, events, dishes, products, pictures, testimonials), shared by every page that lists it.

**Section list**:
A datasource that belongs to one section of one page (its questions, features, plans, figures, logos or steps), named after that page, so that two pages never share it by accident.
_Avoid_: Local datasource

**Navigation**:
The site's datasource of links, read by every header and footer: each link has its label, its address, where it shows and, for a menu, its own links.
_Avoid_: Menu (one menu is one navigation link with links of its own)

**Gallery**:
The catalogue of blocks that ships with Spaka.
_Avoid_: Library, marketplace

**Template**:
A complete, ready-made project that a maker can start a new project from, with its own design, its own blocks, a guide for the agent that adapts it and notes on its design. Made by Spaka or by an outside author.
_Avoid_: Starter, theme; also avoid "template" for the source of a page

**App template**:
A template that is a tool rather than a website to read: its home page is the tool (bookings, registrations, votes), it keeps what visitors send, and it needs a server to be published.
_Avoid_: Web app template, SaaS template

**Template guide**:
What a template tells the agent that adapts it: what the template is and suits, how it is made, how to adapt it, and the choices that vary, page type by page type, which the agent asks before adapting each when the maker's messages leave them open. Read during the adaptation only.
_Avoid_: Template questions, readme

**Adaptation**:
The stage in which a website started from a template is made the maker's, while it is created: the maker chooses the page types to keep, then each is adapted in turn, the home page first, and looked at before the next. Once the last is done, the website is edited as any other.
_Avoid_: Onboarding, setup, wizard, customization

**Page type**:
The pages of a template that share their first folder, with their records: the menu; the events and each event's page; the home page alone. What an adaptation goes through, one at a time.
_Avoid_: Page group, route, section

**Design notes**:
What a template leaves with the website it starts, for the agent's later turns: its type, colors, effects and how its lists work.
_Avoid_: Style guide, template guide

### Making templates

**Category**:
The kind of website a template is listed under on the start screen: business, portfolio, blog, launch, event, product (a product's own site) or app (an app template).

**Wave**:
A set of templates briefed and approved together, then built, so that no two of them share a subject, a font, a signature effect or a move.

**Batch**:
The few templates of a wave that are built at the same time, each on its own.
_Avoid_: Wave (a wave is briefed together, a batch is built together)

**Brief**:
The page that describes one template before it is built (its concept, type, palette, motion and page types), which the template's author approves.
_Avoid_: Spec, mock-up

**Move**:
The one strong composition a visitor remembers on a site's first screen, chosen by the business's character (giant type, full-bleed photo, index…).
_Avoid_: Hero style, layout

**Signature effect**:
The movement that belongs to one template alone and carries its concept, such as Transfer's stencil or Chalk's line drawing itself.

**App template tests**:
What an app template's author writes to show it works as visitors use it (a booking, the last place sent for by two people at once, the reminder the day before), played in the preview and in the Node and Cloudflare exports before it is published. Never in a website.
_Avoid_: Flows, scenarios, bench

**Movement level**:
How much a site moves, set by its character: still, gentle, expressive or orchestrated, and for a template alone, immersive (the whole page a story told as it scrolls).
_Avoid_: Standard template, original design

### Running and shipping

**Runtime**:
The program that turns a project's files into served pages, fragments and form handling. It behaves identically in the preview and once published.
_Avoid_: Server, backend, engine

**Builder**:
Makes a project into a bundle of one kind: static files, a Cloudflare Worker, or a Node.js server (Q575).
_Avoid_: Exporter, adapter, deployer

**Bundle**:
What a builder makes of a project: its files with their fingerprints, of one kind (static, worker, node), which a hosting service puts online. Its fingerprints let a new publish send only what changed.
_Avoid_: Build, artifact, package (a package is what pnpm installs)

**Published site**:
A project once a builder's bundle has been put online, by the maker from an exported folder or by the app to a host the maker has connected, at an address the app knows. A published site keeps the records visitors send.
_Avoid_: Production, live site, deployment

**Secret**:
A value the maker gives the app for one project's server modules, such as a key to a payment or e-mail service. The app keeps it and hands it to the server; it is never written in the project's files and the agent never sees it. A plugin's secret may be kept by Spaka: given to the plugin's setup only, never to the server.
_Avoid_: Environment variable, credential, API key (when meaning any of them)

**Management token**:
The secret the app generates for a published site, which lets the app, and nothing else, read, approve and delete the records that site has collected.
_Avoid_: API key, password, admin token

**Hosting service**:
Puts a builder's bundle online for the maker: Spaka's hosting at `<name>.spaka.page`, the maker's Cloudflare account, GitHub Pages, a platform that runs Docker, the maker's own server; or a folder on this computer, which the maker puts online themselves (Q575). A website is published at one place (Q572).
_Avoid_: Host (the runtime's hosts are its Node and Worker servers), provider, destination

**Spaka account**:
The maker's account at Spaka's hosting, which their websites at `<name>.spaka.page` belong to. The maker signs in to it with a link sent by e-mail, with no password (Q576). It is not one of the agent's accounts (Claude, ChatGPT, OpenAI, Gemini, Vertex AI) (Q581).
_Avoid_: Login, user, profile

**Base path**:
Where a website starts in its address: `/` by default, `/<repository>/` on GitHub Pages. Every address a static export writes starts with it; a website with a server is served from the root. It is set among the website's advanced settings, and GitHub Pages fills it by itself (Q586).
_Avoid_: Base URL, prefix, subdirectory

**Form service**:
A third-party service that receives the forms of a static export, which cannot store them itself.
_Avoid_: Form backend, form provider

### Spaka's own site

**Public site**:
Spaka's own website at `spaka.app`, in English and French, where people learn what Spaka is, download it, browse the templates, and read the help and the blog. It is not a project made in Spaka.
_Avoid_: Landing page, marketing site, homepage (the home page is one of its pages)

## In French

The public site speaks French before the app does; its French words are the app's once the app is translated. The reader is addressed as « vous ».

- **Maker**: addressed directly; when a noun is needed, « créateur, créatrice ». _Avoid_: maker, utilisateur, auteur
- **Template**: « template ». _Avoid_: modèle (that word is the AI's), gabarit, thème
- The AI the agent runs on (Claude, ChatGPT, Gemini…): « IA », or « modèle d'IA » in full. _Avoid_: « modèle » alone
