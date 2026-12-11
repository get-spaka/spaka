import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// A fake of the Antigravity CLI's `login`, `login --no-browser` and `logout`, as
// 1.5.28 prints them, for the screens of Google AI's sign-in (Q805): the browser's
// sign-in waits until cancelled; a code signs in when it is "good". Run as the
// program SPAKA_AGY names, under Spaka's sandbox as the real one is: a shell
// script, since the sandbox reads no node installed under /Users. Not on
// Windows (slice 9).
const SCRIPT = `#!/bin/sh
token="$HOME/.gemini/antigravity-cli/antigravity-oauth-token"
page="https://accounts.google.com/o/oauth2/auth?client_id=e2e&redirect_uri="
case "$1 $2" in
  "logout "*)
    rm -f "$token"; echo "Signed out."; exit 0 ;;
  "login --no-browser")
    printf 'Open this URL in a browser to sign in with Google:\\n\\n  %shttps%%3A%%2F%%2Fantigravity.google%%2Foauth-callback&state=s\\n\\n' "$page"
    echo "Paste the authorization code (or full callback URL) and press Enter:"
    read -r code
    if [ "$code" = "good" ]; then mkdir -p "$(dirname "$token")" && echo "{}" > "$token" && exit 0; fi
    echo "Error: invalid authorization code" >&2; exit 1 ;;
  "login "*)
    printf "Opening your browser to sign in with Google...\\nIf the browser doesn't open automatically, visit:\\n\\n  %shttp%%3A%%2F%%2Flocalhost%%3A62134%%2Fauth%%2Fcallback&state=s\\n\\nWaiting for sign-in to complete...\\n" "$page"
    while :; do sleep 1; done ;;
esac
echo "The e2e fake of agy knows only login and logout." >&2
exit 1
`;

/** Writes the fake into `dir`; its path, for SPAKA_AGY. */
export function writeFakeAgy(dir: string): string {
  const file = join(dir, "agy");
  writeFileSync(file, SCRIPT);
  chmodSync(file, 0o755);
  return file;
}
