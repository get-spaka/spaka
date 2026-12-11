import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// A fake of the Antigravity CLI's `login`, `login --no-browser` and `logout`, as
// 1.5.28 prints them, for the screens of Google AI's sign-in (Q805): the browser's
// sign-in waits until cancelled; a code signs in when it is "good". Run as the
// program SPAKA_AGY names, so a shebang script: not on Windows (slice 9).
const SCRIPT = String.raw`#!/usr/bin/env node
const { mkdirSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const token = join(process.env.HOME, ".gemini", "antigravity-cli", "antigravity-oauth-token");
const argv = process.argv.slice(2);
const page = "https://accounts.google.com/o/oauth2/auth?client_id=e2e&redirect_uri=";
const signIn = () => { mkdirSync(join(token, ".."), { recursive: true }); writeFileSync(token, "{}"); process.exit(0); };
if (argv[0] === "logout") { rmSync(token, { force: true }); console.log("Signed out."); process.exit(0); }
else if (argv.includes("--no-browser")) {
  console.log("Open this URL in a browser to sign in with Google:\n\n  " + page + "https%3A%2F%2Fantigravity.google%2Foauth-callback&state=s\n");
  process.stdout.write("Paste the authorization code (or full callback URL) and press Enter:\n");
  let input = "";
  process.stdin.on("data", (c) => { input += c; if (input.includes("\n")) { if (input.trim() === "good") signIn(); console.error("Error: invalid authorization code"); process.exit(1); } });
} else if (argv[0] === "login") {
  console.log("Opening your browser to sign in with Google...\nIf the browser doesn't open automatically, visit:\n\n  " + page + "http%3A%2F%2Flocalhost%3A62134%2Fauth%2Fcallback&state=s\n\nWaiting for sign-in to complete...");
  setInterval(() => {}, 1000);
} else { console.error("The e2e fake of agy knows only login and logout."); process.exit(1); }
`;

/** Writes the fake into `dir`; its path, for SPAKA_AGY. */
export function writeFakeAgy(dir: string): string {
  const file = join(dir, "agy");
  writeFileSync(file, SCRIPT);
  chmodSync(file, 0o755);
  return file;
}
