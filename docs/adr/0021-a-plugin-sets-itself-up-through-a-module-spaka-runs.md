---
status: accepted (2026-12-03, Q661-Q665)
---

# A plugin sets itself up through a module Spaka runs, with secrets Spaka keeps from the server

The e-mail plugin ([ADR 0020](0020-plugins-are-npm-packages-that-describe-themselves.md)) needs more than a key to send: the website's domain set up in Resend or Postmark, DNS records set, then checked. Other plugins will have such steps too, such as a payment account's webhook. Matt asked that none of this be the e-mail plugin's own screens in the app: every plugin gets the same page, which shows its settings, its secrets and where it stands.

- **The plugin brings its setup**, a module its `spaka` field names (`setup`). Spaka runs it on the maker's computer, in Electron run as Node, under Node's permission model: it reads Spaka's script for it and the website's installed packages, writes nothing, and may call the network. It exports `state(ctx)`, which says where the plugin stands as rows (ready, waiting, missing, failed, each with an optional button) and DNS records, and `act(action, ctx)`, which does what a button asks. A run that takes longer than a minute is stopped.
- **Its context**: its secrets, its settings, the website's published domain and host, a small store Spaka keeps for it per website, and, on Spaka's hosting only, `dns.set` and `dns.get`, which Spaka passes to get-spaka/hosting for records under that website's name only, owned by that plugin.
- **Secrets kept by Spaka** (`"server": false`) go to the setup alone, never to the website's server modules, in the preview or published, nor to an export. A key that can change a whole account, like Postmark's account token, stays on the maker's computer.
- **Settings** are values that are not secret, such as the address e-mails come from. They are kept in the website's folder, in its package.json's `spaka` field since Q713 (`.spaka/plugins.json` before), and the modules read them from `env` beside the secrets. A default may say `{domain}`, the website's published domain.
- **The page** is drawn by the app from what the plugin says. The app knows no e-mail service.

## Considered options

- **The setup in the app**, as code of Spaka's for Resend and Postmark. Quicker for one plugin, but every new service would need a new version of the app, and no one outside Spaka could write a plugin that sets itself up.
- **The setup as a server module of the website**, run by the preview's server. It would need the account token on the website's server, the one place that token should never reach, and it could not run before the website has a server.
- **Settings as secrets.** One list is simpler, but an address is not secret: it belongs in the website's folder, which goes with it to another computer, and the maker should see it written out.
- **DNS records at the website's name itself** (`<name>.spaka.app`). A record there would hide the name from the `*.spaka.app` wildcard that serves the website, so the hosting refuses it; mail is sent from a name under it (`send.<name>.spaka.app`) and DMARC sits at `_dmarc.<name>.spaka.app`.
