---
status: accepted (2026-12-03, Q638-Q643)
---

# Plugins are npm packages that describe themselves, published by Spaka under @get-spaka

The app templates need what no website of Spaka's could do yet: sending an e-mail (a confirmation, a private link, a reminder). Other needs will follow, such as taking a payment. Spaka adds none of them to its runtime. A **plugin** brings each one: an npm package, published first by Spaka under the `@get-spaka` scope on npmjs.com, later by other authors or companies.

- **A plugin is a package** ([ADR 0013](0013-packages-installed-by-spakas-own-pnpm.md)). It is added through `add_package`, installed by Spaka's pnpm, imported by the site's server modules ([ADR 0014](0014-server-modules-run-by-spakas-node.md)) and bundled by every builder, like any other package. Nothing in the runtime loads it.
- **It describes itself** in its `package.json`, under a `spaka` field: what it gives a website, the secrets it needs (asked through `ask_secret`, kept by the app, never in the project), and a note for the agent. Spaka reads that field to show it as a plugin among the website's packages and to hand its note to the agent.
- **Spaka's plugins live in get-spaka/plugins**, a folder each, published to npmjs.com by the repository's GitHub Actions with provenance. Spaka's rules (Q500) take a `@get-spaka` package with that provenance whatever its age and weekly downloads, which a new plugin could not meet.
- **The e-mail plugin**, `@get-spaka/email`, sends through Resend or Postmark with the maker's key. On Spaka's hosting it sets the e-mail records of the website's own subdomain itself, through an API of get-spaka/hosting that allows only those kinds of record under that name; once spaka.app is on the Public Suffix List, as planned, each subdomain carries its own DMARC policy. An advanced mode shows the records to copy, for a domain of the maker's own elsewhere. In the preview nothing is sent: each e-mail is kept and shown in the app.
- **Hooks**, where a plugin acts when something happens in Spaka (a record approved in the Content tab), and plugins by other authors are left for later. The app itself still has no plugin system.

## Considered options

- **E-mail built into the runtime**, as `ctx.email`. Quicker for one service, but each new service (payments, maps, SMS) would grow the runtime and every builder, and no one outside Spaka could add one.
- **GitHub's npm registry** for the `@get-spaka` scope. Publishing from get-spaka/plugins is simpler there, but installing even a public package from it asks for a token, which a maker's project would have to hold.
- **A plugin format of Spaka's own**, a folder copied into the project like a gallery block. It would escape the package rules and their checks, need a second way to update, and could not depend on other packages.
- **Only one e-mail service.** Resend is simpler to start with, Postmark is known for delivering; makers already hold an account at one or the other, so both are there from the start.
