import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// A fake of the Antigravity CLI's `login`, `login --no-browser` and `logout`, as
// 1.5.28 prints them, for the screens of Google AI's sign-in (Q805): the browser's
// sign-in waits until cancelled; a code signs in when it is "good". Run under
// Spaka's sandbox as the real one is. On macOS a shell script, since the sandbox
// reads no node installed under /Users; on Windows a script for node, run by the
// node of these checks (SPAKA_AGY_SCRIPT), whose folder the sandbox is granted.
const SHELL = `#!/bin/sh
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

const NODE = String.raw`
const { mkdirSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const token = join(process.env.HOME, ".gemini", "antigravity-cli", "antigravity-oauth-token");
const page = "https://accounts.google.com/o/oauth2/auth?client_id=e2e&redirect_uri=";
const [command, flag] = process.argv.slice(2);
if (command === "logout") {
  rmSync(token, { force: true });
  console.log("Signed out.");
  process.exit(0);
} else if (command === "login" && flag === "--no-browser") {
  console.log("Open this URL in a browser to sign in with Google:\n\n  " + page + "https%3A%2F%2Fantigravity.google%2Foauth-callback&state=s\n");
  console.log("Paste the authorization code (or full callback URL) and press Enter:");
  let input = "";
  process.stdin.on("data", (c) => {
    input += c;
    if (!input.includes("\n")) return;
    if (input.trim() === "good") {
      mkdirSync(join(token, ".."), { recursive: true });
      writeFileSync(token, "{}");
      process.exit(0);
    }
    console.error("Error: invalid authorization code");
    process.exit(1);
  });
} else if (command === "login") {
  console.log("Opening your browser to sign in with Google...\nIf the browser doesn't open automatically, visit:\n\n  " + page + "http%3A%2F%2Flocalhost%3A62134%2Fauth%2Fcallback&state=s\n\nWaiting for sign-in to complete...");
  setInterval(() => {}, 1000);
} else {
  console.error("The e2e fake of agy knows only login and logout.");
  process.exit(1);
}
`;

/** Writes the fake into `dir`; the app's environment to run it (SPAKA_AGY, and on Windows SPAKA_AGY_SCRIPT). */
export function writeFakeAgy(dir: string): Record<string, string> {
  if (process.platform === "win32") {
    const script = join(dir, "agy.cjs");
    writeFileSync(script, NODE);
    return { SPAKA_AGY: process.execPath, SPAKA_AGY_SCRIPT: script };
  }
  const file = join(dir, "agy");
  writeFileSync(file, SHELL);
  chmodSync(file, 0o755);
  return { SPAKA_AGY: file };
}
