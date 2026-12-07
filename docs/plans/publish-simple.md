# Publishing: a simple path, an advanced mode, and the domain name

## Status (2026-11-28): Done; slice 3 set aside

| Slice | Done | Commits |
|---|---|---|
| 1. The texts, the dialog, the guides and the READMEs (Q552-Q555) | ✅ | b61d1ab |
| 2. The server export with `compose.yaml` and Caddy, the domain in `.env` (Q556) | ✅ | b61d1ab. Run for real under Docker on 2026-11-27, over HTTP then over HTTPS on a `.localhost` name |
| 3. A real website put online at Netlify, a real domain name connected | — | set aside: Matt does not see the need for it (2026-11-28) |

## Context

The Publish dialog showed three ways as equals, named by their technique ("Static files", "Node.js server", "Cloudflare Worker"), with no default choice (Q181), then three hosts side by side. A maker without technical knowledge could not choose, and nothing explained how to connect a domain name.

## What is decided

- Spaka does not host websites yet: today, putting a website online goes through a third-party service. Spaka's hosting, which Matt plans soon (Q181), will be one more way in this dialog: no text says that Spaka never hosts (Q552; Matt, 2026-11-28).
- The simple path (Q553): the static export, "With a hosting service", recommended and chosen on the first export, put online by dragging the folder onto Netlify Drop, step by step. Cloudflare Pages, GitHub Pages and "any other host" are folded under "Other hosting services".
- The advanced mode (Q553, Q554), folded under "Other ways to publish (advanced)": "On Cloudflare" first (free for a small website, no server to rent), then "On a server (Docker or Node.js)". It opens by itself when one of these ways was used last time, or when the simple path is refused.
- Simple path refused (a page shows what visitors send): the card stays, and says that a server is needed, and someone comfortable with a terminal.
- Static is not offered a second time in the advanced mode: it is the same builder and the same folder.
- The domain name (Q555): a fourth part, optional and folded, written for the chosen way, with a link to the host's help; the same section in the Node and Cloudflare READMEs. We name the record type and the place where the host shows the value, never a host's address.

## The server export's compose (Q556)

- `compose.yaml` runs the website and Caddy; `Caddyfile` reads `SPAKA_DOMAIN`, which the maker writes in `.env`. Empty: HTTP on port 80.
- The website's port is not published; `SPAKA_PROXY=1` makes the server trust the visitor's address that Caddy gives (`packages/runtime/src/hosts/node.ts`).
- A new export keeps what the maker wrote in `.env`: `exportProject` reads the old one before deleting, `writeEnv` (`packages/builder/src/shared.ts`) merges.

## What changed

- `apps/desktop/src/shared/strings/en.ts` (`export` block): all the texts.
- `apps/desktop/src/renderer/components/ExportDialog.tsx`: the simple path, "Other ways to publish (advanced)", Cloudflare first, the Netlify steps with their two buttons, "Other hosting services", the "domain" part.
- `packages/builder/src/builders/`: the guides' ids (`static`: open, drop, keep, update, forms; `node`: docker, server, address) and the Node and Cloudflare READMEs. The exports themselves do not change.
- `apps/desktop/src/shared/ipc.ts`, `apps/desktop/src/main/index.ts`: `export:open-host` also opens the "domain" help pages.
- `apps/desktop/skills/spaka-help/SKILL.md`, `GLOSSARY.md` (Hosting service), `docs/v2.0-decisions.md`.

## Checking

- `pnpm check`, then the `export`, `servers` and `published` e2e tests.
- The screenshots `e2e/.runs/export-dialog*.png`, `publish-refused.png`, `publish-node.png`.
- Not checked: Caddy's HTTPS certificate for a real domain name. Slice 3 is set aside (Matt, 2026-11-28).
