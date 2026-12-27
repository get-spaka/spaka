# Releasing Spaka

A tag `vX.Y.Z` on `main` builds and publishes a release (`.github/workflows/release.yml`):

- macOS, Apple silicon: a `.dmg` to download and a `.zip` the app updates itself from, signed with the Developer ID Application certificate and notarized by Apple;
- Windows, x64, beta: an NSIS installer, unsigned (Q365);
- Linux, x64: a `.deb`, once Spaka's apt repository has its key ([below](#the-apt-repository-once)); without it, a release has no Linux part;
- `latest-mac.yml` and `latest.yml`, which the app reads to update itself on macOS and Windows. On Linux, the system updates it from the apt repository (Q815).

Releases are published on [get-spaka/spaka](https://github.com/get-spaka/spaka/releases), which is public: the app updates itself from there, and the README's download link points there.

The builds attach their files to a draft release; once all are there the release is published, with `docs/releases/X.Y.Z.md` as its notes. A tag with a dash (`v0.2.1-rc.0`) is a pre-release: the app does not offer it as an update to a stable version. The job `apt` then sends the published `.deb` to the apt repository, and announces it: the `release` environment asks for an approval for it too, after the builds'. Give it at once: until then, the first `.deb` of a suite, downloaded from the release page, points `apt` at a suite that is not there yet.

## Each release

1. Set the version in `apps/desktop/package.json` (the tag must be `v` + that version: the workflow checks).
2. Write `docs/releases/X.Y.Z.md` (a pre-release uses the notes of its version, `X.Y.Z`, if they exist).
3. Commit, push, then tag and push the tag:

   ```bash
   git tag v0.2.1 && git push origin v0.2.1
   ```

4. Check the release page: the `.dmg`, the `.zip`, the `.exe`, `latest-mac.yml`, `latest.yml`, and the `.deb` when Linux is part of it. The job `apt` says which suites announce the version. When it fails, run that job again, alone ("Re-run all jobs" is refused once the release is published): it leaves what was already sent as it is.

## Release candidates (Q766)

A version is tried as candidates before it is published, in Changesets' pre-release mode:

1. `pnpm changeset pre enter rc` writes `.changeset/pre.json`, in a pull request of its own. From then on, the pull request "chore: release" makes `X.Y.Z-rc.0`, then `-rc.1`, and so on.
2. Merge "chore: release", then tag `vX.Y.Z-rc.N`. The release is marked as a pre-release, with `docs/releases/X.Y.Z.md` as its notes, written by hand in this mode. The site's download buttons keep pointing to the latest stable version, since GitHub's latest release leaves pre-releases out.
3. A next candidate needs a new changeset that releases the app: the changesets already brought stay in `.changeset/pre/` and do not bump it again. Try the update from one candidate to the next on macOS and Windows, and on Linux once it is part of the release: `sudo apt update && sudo apt upgrade`, from the suite `candidate`. A computer whose Spaka was first installed from a stable version joins it with `Suites: candidate` in `/etc/apt/sources.list.d/spaka.sources`.
4. `pnpm changeset pre exit`, in a pull request: the next "chore: release" makes `X.Y.Z`, tagged `vX.Y.Z`.

## The release's secrets, once

The apt repository's are [below](#the-apt-repository-once).

Settings → Environments → `release` → Add environment secret: the secrets of the `release` environment, which only the tags `v*` reach, never the repository's secrets, which every branch reaches. Nobody but the maintainer handles their values. They come from the Apple Developer team Nendo (RJPFVXJ8M9, Q767); they were set on 2026-12-07.

| Secret | What it is |
|---|---|
| `CSC_LINK` | The **Developer ID Application** certificate with its private key, exported from Keychain Access as a `.p12`, then encoded: `base64 -i certificate.p12 \| pbcopy` |
| `CSC_KEY_PASSWORD` | The password chosen when exporting the `.p12` |
| `APPLE_API_KEY` | The content of an App Store Connect API key's `.p8` file (App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys, role Developer) |
| `APPLE_API_KEY_ID` | That key's ID |
| `APPLE_API_ISSUER` | The Issuer ID shown above the keys |

The certificate is created at developer.apple.com → Certificates → "+" → Developer ID Application (G2 Sub-CA), from a certificate signing request made in Keychain Access, then installed by double-clicking it. Keychain Access also needs Apple's "Developer ID - G2" intermediate certificate (from apple.com/certificateauthority) for a signature to build its chain.

## The apt repository, once

`https://apt.spaka.app` is an R2 bucket that `scripts/apt-repository.ts` writes to, with two suites: `stable` gets the stable versions, `candidate` the candidates and the stable ones. The `.deb` registers the one of its own version. Only the maintainer does these steps and handles the private key and the token.

**Do steps 1 to 3 at any time. Step 4 only once 0.2.1 is published: committing the public key makes Linux part of the next release.**

### 1. The key

On a Mac, with `brew install gnupg`, in one terminal window:

```bash
umask 077
export GNUPGHOME=$(mktemp -d)
gpg --batch --passphrase '' --quick-generate-key 'Spaka apt repository <spaka-team@proton.me>' ed25519 sign never
gpg --armor --export-secret-keys > ~/spaka-apt-private.asc
gpg --armor --export > ~/spaka-apt-key.asc
gpg --show-keys ~/spaka-apt-key.asc
```

- `spaka-apt-private.asc` is the private key, with no password: whoever has it can sign an update of Spaka. Keep two copies offline (the password manager, and a USB key put away), with the fingerprint the last command shows.
- `spaka-apt-key.asc` is the public key, which everyone may read. It never expires: an expired one would stop the updates of every installed Spaka.

### 2. The bucket and its domain, on Cloudflare

1. R2 → Create bucket: `spaka-apt`, Standard storage. A version takes about 200 MB, and the free tier holds 10 GB.
2. In its settings: leave the `r2.dev` address off, and add the custom domain `apt.spaka.app`, TLS 1.2 at minimum.
3. In its settings, a bucket lock rule on the prefix `pool/`, with no end: a published package can then no longer be replaced or deleted, even with the token.
4. On the zone `spaka.app`, a Cache Rule for `http.host eq "apt.spaka.app"`: eligible for cache, Edge TTL and Browser TTL "Use cache-control header if present". The script's headers decide: a year for the packages, the index checked each time.
5. On the zone, a custom WAF rule, action "Block". Bot Fight Mode stays off, as for `templates.spaka.app`: `apt` cannot answer a challenge.

   ```
   (http.host eq "apt.spaka.app") and (
     not http.request.method in {"GET" "HEAD"}
     or http.request.uri.query ne ""
     or not (starts_with(http.request.uri.path, "/dists/") or starts_with(http.request.uri.path, "/pool/"))
   )
   ```

6. R2 → Manage API tokens → Create: "Object Read & Write", limited to the bucket `spaka-apt`. Not the templates' token, which writes to theirs alone.

To check, `curl -sI https://apt.spaka.app/dists/stable/InRelease` answers 404 until the first stable version, and `curl -sI https://apt.spaka.app/` answers 403.

### 3. The secrets, in the environment `release`

Settings → Environments → `release`, never the repository's secrets:

| Name | What it is |
|---|---|
| `APT_SIGNING_KEY` (secret) | The whole content of `spaka-apt-private.asc`: `pbcopy < ~/spaka-apt-private.asc` |
| `R2_ACCOUNT_ID` (secret) | The Cloudflare account's ID |
| `R2_ACCESS_KEY_ID` (secret) | The token's access key ID |
| `R2_SECRET_ACCESS_KEY` (secret) | The token's secret access key |
| `R2_BUCKET` (variable) | `spaka-apt` |

Once the two offline copies are made and checked, remove what is left on the Mac: `rm ~/spaka-apt-private.asc && rm -r "$GNUPGHOME"`.

### 4. The public key, after 0.2.1

In a pull request, put `spaka-apt-key.asc` at `apps/desktop/build/linux/apt-key.asc`. The next tag then builds the `.deb`, attaches it to the release and sends it to the repository. If the private key is not the pair of this one, the job `apt` refuses and sends nothing.

### A bad version

Release a higher one (0.3.2 after 0.3.1), even if it is 0.3.0's code again. `apt` never goes back to an older version by itself, so the computers that took the bad one need it anyway. Do not delete a package a suite still announces: every update of Spaka would then fail, and the script does not put an older version back.

### Replacing the key

- **Planned**: run step 1 again, whole, in a new terminal window: its `GNUPGHOME` is a new one, without which `gpg` refuses a second key of the same name. Then, in the same window and from the repository's folder, add the old public key and export both into one file:

  ```bash
  gpg --import apps/desktop/build/linux/apt-key.asc
  gpg --armor --export > ~/spaka-apt-key.asc
  ```

  Make the two offline copies of the new private key, then remove it from the Mac, as at the end of step 3: `APT_SIGNING_KEY` gets it later, from a copy.

  Commit the public file as `apt-key.asc`, and release a version still signed with the first key. Each installed Spaka takes both keys with that update. Once most have it, put the new private key in `APT_SIGNING_KEY`, and leave the old public key out of the version after.
- **Leaked**: whoever has the key also needs to write to the bucket, or to stand between it and a maker, to send them anything. Revoke the R2 token, make another (step 2.6) and put it in the environment `release`, then replace the key as above, both releases close together.
- **Lost, with both copies**: the secret in GitHub still signs, though nobody can read it back: replace the key as planned. If the secret is lost too, the installed ones refuse every new index, and each maker has to install the new `.deb` by hand.

## Building on a Mac

`pnpm --filter @spaka/desktop dist:mac` builds the signed `.dmg` and `.zip` locally with the Developer ID certificate in the keychain (`CSC_NAME` picks one when there are several), and notarizes them when `APPLE_API_KEY` (the `.p8` file's path), `APPLE_API_KEY_ID` and `APPLE_API_ISSUER` are set. `pnpm --filter @spaka/desktop package` stays the unsigned app the checks use.

The official Claude binary inside the app keeps Anthropic's own signature (ADR 0002): the app's signing leaves it out (`signIgnore`).

## Building on Linux

`pnpm --filter @spaka/desktop dist:linux` builds the `.deb` (x64) in `apps/desktop/dist`, with zig installed for Spaka's sandbox; without `apps/desktop/build/linux/apt-key.asc`, it says "file source doesn't exist" and the package registers no apt repository. `-c.deb.compression=gz` after it is several minutes quicker, for a larger file. `package:linux` stops at the unpacked app.
