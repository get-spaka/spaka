import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { tokenFile } from "./account";
import { AgyLogin, type AgyLoginState } from "./login";

// A fake of the CLI's `login`, `login --no-browser` and `logout`, as 1.5.28 prints them.
const FAKE_LOGIN = String.raw`
const { appendFileSync, mkdirSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const mode = process.env.FAKE_LOGIN_MODE;
const token = join(process.env.HOME, ".gemini", "antigravity-cli", "antigravity-oauth-token");
appendFileSync(process.env.FAKE_LOGIN_LOG, JSON.stringify(process.argv.slice(2)) + "\n");
const argv = process.argv.slice(2);
const page = "https://accounts.google.com/o/oauth2/auth?client_id=x&redirect_uri=";
const signIn = () => { mkdirSync(join(token, ".."), { recursive: true }); writeFileSync(token, "{}"); process.exit(0); };
if (argv[0] === "logout") { rmSync(token, { force: true }); console.log("Signed out."); process.exit(0); }
if (argv.includes("--no-browser")) {
  console.log("Open this URL in a browser to sign in with Google:\n\n  " + page + "https%3A%2F%2Fantigravity.google%2Foauth-callback&state=s\n");
  process.stdout.write("Paste the authorization code (or full callback URL) and press Enter:\n");
  let input = "";
  process.stdin.on("data", (c) => { input += c; if (input.includes("\n")) { if (input.trim() === "good") signIn(); console.error("Error: invalid authorization code"); process.exit(1); } });
  process.stdin.on("end", () => { console.error("Error: login cancelled: no authorization code was entered"); process.exit(1); });
} else {
  console.log("Opening your browser to sign in with Google...\nIf the browser doesn't open automatically, visit:\n\n  " + page + "http%3A%2F%2Flocalhost%3A62134%2Fauth%2Fcallback&state=s\n\nWaiting for sign-in to complete...");
  if (mode === "ok") setTimeout(signIn, 100);
  else if (mode === "refused") setTimeout(() => { console.error("Error: access_denied"); process.exit(1); }, 100);
  else setInterval(() => {}, 1000);
}
`;

let dir: string;
let home: string;
let fake: string;
let states: AgyLoginState[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-agy-login-"));
  home = join(dir, "home");
  fake = join(dir, "fake-login.cjs");
  writeFileSync(fake, FAKE_LOGIN);
  process.env.FAKE_LOGIN_LOG = join(dir, "login.log");
  states = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const login = () =>
  new AgyLogin({
    command: async () => ({ cmd: process.execPath, args: [fake] }),
    home,
    changed: () => states.push(l.state()),
  });
let l: AgyLogin;
const calls = () =>
  readFileSync(process.env.FAKE_LOGIN_LOG as string, "utf8")
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));

test("signing in with the browser: Google's page kept for the maker, done once the CLI ends", async () => {
  process.env.FAKE_LOGIN_MODE = "ok";
  l = login();
  expect(await l.signIn()).toBe(true);
  expect(existsSync(tokenFile(home))).toBe(true);
  expect(states.some((s) => s.signingIn && s.url?.includes("localhost%3A62134"))).toBe(true);
  expect(l.state()).toEqual({ signingIn: false });
  expect(calls()).toEqual([["login"]]);
});

test("a sign-in refused says why in the CLI's words; one cancelled says nothing", async () => {
  process.env.FAKE_LOGIN_MODE = "refused";
  l = login();
  expect(await l.signIn()).toBe(false);
  expect(l.state()).toEqual({ signingIn: false, failed: "access_denied" });
  process.env.FAKE_LOGIN_MODE = "hang";
  const pending = l.signIn();
  await until(() => !!l.state().url);
  l.cancel();
  expect(await pending).toBe(false);
  expect(l.state()).toEqual({ signingIn: false });
});

test("with no browser coming back: Google's page, then the code it shows, sent to the CLI", async () => {
  l = login();
  const pending = l.signIn({ code: true });
  await until(() => !!l.state().awaitingCode);
  expect(l.state().url).toContain("antigravity.google");
  l.submitCode("  good ");
  expect(await pending).toBe(true);
  expect(existsSync(tokenFile(home))).toBe(true);
  expect(calls()).toEqual([["login", "--no-browser"]]);
});

test("a wrong code fails with the CLI's words", async () => {
  l = login();
  const pending = l.signIn({ code: true });
  await until(() => !!l.state().awaitingCode);
  l.submitCode("bad");
  expect(await pending).toBe(false);
  expect(l.state().failed).toBe("invalid authorization code");
});

test("signing out: the CLI clears its token", async () => {
  mkdirSync(join(home, ".gemini", "antigravity-cli"), { recursive: true });
  writeFileSync(tokenFile(home), "{}");
  l = login();
  await l.signOut();
  expect(existsSync(tokenFile(home))).toBe(false);
  expect(calls()).toEqual([["logout"]]);
});

async function until(ok: () => boolean) {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 50));
  expect(ok()).toBe(true);
}
