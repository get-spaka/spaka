---
status: accepted (2026-11-29, Q575; supersedes Q534 in ADR 0015)
---

# A builder makes a bundle, a hosting service puts it online

Spaka's own hosting, at `<name>.spaka.app`, is to become the recommended way to publish (Q571), beside the maker's Cloudflare account, Netlify, a server and a plain folder. One kind of output goes to several of them: static files to Netlify, a web host or a folder; a Worker to Spaka's hosting or the maker's Cloudflare account. With a builder that both makes and deploys (Q534), each new place would be a new builder or a branch inside one, and the Publish dialog would keep naming builders in its code.

So the two roles are split (Q575):

- A **builder** makes a **bundle** of one kind, `static`, `worker` or `node`: its files with their fingerprints (sha256, size, type), its headers and redirects written neutrally, the names of its secrets, its migrations, its warnings. It is built in the app's own data folder, with its steps reported and a way to stop it.
- What a website needs (pages showing what visitors send, forms, server modules answering forms or calls, files written, secrets) is worked out once from its files. Each kind of bundle says what it can run, so the app can say, before anything is built, why a hosting service cannot take a website.
- A **hosting service** takes the kinds it accepts and puts a bundle online: it connects the maker's account if it has one, deploys (sending only the files whose fingerprints changed where the service allows it), and, where it can, reads its deployments, goes back to an earlier one, connects a domain name, and gives the app the address of the published site's management API.
- A folder on this computer is a hosting service too, so an export into a folder stays possible for every kind (Q531). The maker's Cloudflare account, deployed with Spaka's wrangler (ADR 0015), is another one.
- Spaka's hosting takes the `worker` bundle the Cloudflare builder already makes, deployed through Spaka's API instead of the maker's account, onto Cloudflare's Workers for Platforms (Q578): a Worker per website in a dispatch namespace, reached on `<name>.spaka.app`.
- A website is published at one place (Q572). The app keeps where, and its last deployment, for each website on this machine; the published site's address also in the project's `.spaka/`, as Q183 does; and any token in its encrypted vault.

## Considered options

- **Keep Q534: a builder makes and deploys.** Fewer types, but Spaka's hosting and the maker's Cloudflare account would be two builders sharing one output, and each static hosting service another.
- **A hosting service that also builds.** Each would pick its output, but the same static or Worker build would be written several times.

## Consequences

- `packages/builder` returns a bundle instead of writing into the maker's folder, and the app gains one file per hosting service, in place of the builder ids the Publish dialog names today.
- The glossary gains **Bundle**; **Builder** and **Hosting service** are reworded.
- The fingerprints give the screens of Q571 what they show: the changes not online yet, and a second publish faster than the first.
