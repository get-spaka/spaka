# Releasing Spaka

A tag `vX.Y.Z` on `main` builds and publishes a release (`.github/workflows/release.yml`):

- macOS, Apple silicon: a `.dmg` to download and a `.zip` the app updates itself from, signed with the Developer ID Application certificate and notarized by Apple;
- Windows, x64, beta: an NSIS installer, unsigned (Q365);
- `latest-mac.yml` and `latest.yml`, which the app reads to update itself.

Releases are published on [get-spaka/spaka](https://github.com/get-spaka/spaka/releases), which is public: the app updates itself from there, and the README's download link points there.

The two builds attach their files to a draft release; once both are there the release is published, with `docs/releases/X.Y.Z.md` as its notes. A tag with a dash (`v0.2.1-rc.0`) is a pre-release: the app does not offer it as an update to a stable version.

## Each release

1. Set the version in `apps/desktop/package.json` (the tag must be `v` + that version: the workflow checks).
2. Write `docs/releases/X.Y.Z.md` (a pre-release uses the notes of its version, `X.Y.Z`, if they exist).
3. Commit, push, then tag and push the tag:

   ```bash
   git tag v0.2.1 && git push origin v0.2.1
   ```

4. Check the release page: the `.dmg`, the `.zip`, the `.exe`, `latest-mac.yml`, `latest.yml`.

## Release candidates (Q766)

A version is tried as candidates before it is published, in Changesets' pre-release mode:

1. `pnpm changeset pre enter rc` writes `.changeset/pre.json`, in a pull request of its own. From then on, the pull request "chore: release" makes `X.Y.Z-rc.0`, then `-rc.1`, and so on.
2. Merge "chore: release", then tag `vX.Y.Z-rc.N`. The release is marked as a pre-release, with `docs/releases/X.Y.Z.md` as its notes, written by hand in this mode. The site's download buttons keep pointing to the latest stable version, since GitHub's latest release leaves pre-releases out.
3. A next candidate needs a new changeset that releases the app: the changesets already brought stay in `.changeset/pre/` and do not bump it again. Try the update from one candidate to the next on macOS and Windows.
4. `pnpm changeset pre exit`, in a pull request: the next "chore: release" makes `X.Y.Z`, tagged `vX.Y.Z`.

## The release's secrets, once

Settings → Environments → `release` → Add environment secret: the secrets of the `release` environment, which only the tags `v*` reach, never the repository's secrets, which every branch reaches. Nobody but the maintainer handles their values. They come from the Apple Developer team Nendo (RJPFVXJ8M9, Q767); they were set on 2026-12-07.

| Secret | What it is |
|---|---|
| `CSC_LINK` | The **Developer ID Application** certificate with its private key, exported from Keychain Access as a `.p12`, then encoded: `base64 -i certificate.p12 \| pbcopy` |
| `CSC_KEY_PASSWORD` | The password chosen when exporting the `.p12` |
| `APPLE_API_KEY` | The content of an App Store Connect API key's `.p8` file (App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys, role Developer) |
| `APPLE_API_KEY_ID` | That key's ID |
| `APPLE_API_ISSUER` | The Issuer ID shown above the keys |

The certificate is created at developer.apple.com → Certificates → "+" → Developer ID Application (G2 Sub-CA), from a certificate signing request made in Keychain Access, then installed by double-clicking it. Keychain Access also needs Apple's "Developer ID - G2" intermediate certificate (from apple.com/certificateauthority) for a signature to build its chain.

## Building on a Mac

`pnpm --filter @spaka/desktop dist:mac` builds the signed `.dmg` and `.zip` locally with the Developer ID certificate in the keychain (`CSC_NAME` picks one when there are several), and notarizes them when `APPLE_API_KEY` (the `.p8` file's path), `APPLE_API_KEY_ID` and `APPLE_API_ISSUER` are set. `pnpm --filter @spaka/desktop package` stays the unsigned app the checks use.

The official Claude binary inside the app keeps Anthropic's own signature (ADR 0002): the app's signing leaves it out (`signIgnore`).

## Building on Linux

`pnpm --filter @spaka/desktop dist:linux` builds the `.deb` (x64) in `apps/desktop/dist`, with zig installed for Spaka's sandbox; it is not part of a release yet ([the plan](plans/linux.md), slice 5). `-c.deb.compression=gz` after it is several minutes quicker, for a larger file. `package:linux` stops at the unpacked app.
