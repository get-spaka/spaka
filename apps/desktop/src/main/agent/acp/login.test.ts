import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { seatbeltAvailable } from "../pi/shell";
import { builtSandbox } from "../sandbox-for-tests";
import { windowsConfine } from "../windows-sandbox";
import { tokenFile } from "./account";
import { AgyLogin, type AgyLoginOptions, type AgyLoginState } from "./login";
import { ensureHome } from "./spawn";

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
if (argv[0] === "logout") { if (mode === "logoutHangs") setInterval(() => {}, 1000); else setTimeout(() => { rmSync(token, { force: true }); console.log("Signed out."); process.exit(0); }, mode === "logoutSlow" ? 300 : 0); }
else 
if (argv.includes("--no-browser")) {
  console.log("Open this URL in a browser to sign in with Google:\n\n  " + page + "https%3A%2F%2Fantigravity.google%2Foauth-callback&state=s\n");
  process.stdout.write("Paste the authorization code (or full callback URL) and press Enter:\n");
  let input = "";
  process.stdin.on("data", (c) => { input += c; if (input.includes("\n")) { if (input.trim() === "good") signIn(); console.error("Error: invalid authorization code"); process.exit(1); } });
  process.stdin.on("end", () => { console.error("Error: login cancelled: no authorization code was entered"); process.exit(1); });
} else {
  // Its address in two pieces, as a pipe may hand it over.
  process.stdout.write("Opening your browser to sign in with Google...\nIf the browser doesn't open automatically, visit:\n\n  " + page + "http%3A%2F%2Flocal");
  setTimeout(() => process.stdout.write("host%3A62134%2Fauth%2Fcallback&state=s\n\nWaiting for sign-in to complete...\n"), 50);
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

const login = (command: AgyLoginOptions["command"] = async () => ({ cmd: process.execPath, args: [fake] })) =>
  new AgyLogin({ command, home, changed: () => states.push(l.state()), logoutTimeoutMs: 500 });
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
  // Never the address cut in two.
  expect(states.filter((s) => s.url).every((s) => s.url?.endsWith("state=s"))).toBe(true);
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

test("a wrong code: checked, then refused, said as the code's, in the CLI's words", async () => {
  l = login();
  const pending = l.signIn({ code: true });
  await until(() => !!l.state().awaitingCode);
  l.submitCode("bad");
  expect(l.state()).toMatchObject({ signingIn: true, awaitingCode: false, checkingCode: true });
  expect(await pending).toBe(false);
  expect(l.state()).toEqual({ signingIn: false, failed: "invalid authorization code", codeRefused: true });
});

test("a browser sign-in that fails is not the code's", async () => {
  process.env.FAKE_LOGIN_MODE = "refused";
  l = login();
  expect(await l.signIn()).toBe(false);
  expect(l.state().codeRefused).toBeUndefined();
});

test("signing out: the CLI clears its token", async () => {
  mkdirSync(join(home, ".gemini", "antigravity-cli"), { recursive: true });
  writeFileSync(tokenFile(home), "{}");
  l = login();
  await l.signOut();
  expect(existsSync(tokenFile(home))).toBe(false);
  expect(calls()).toEqual([["logout"]]);
});

test("a second sign-in while one runs waits for it: one CLI, one browser", async () => {
  process.env.FAKE_LOGIN_MODE = "ok";
  l = login();
  const [a, b] = await Promise.all([l.signIn(), l.signIn()]);
  expect([a, b]).toEqual([true, true]);
  expect(calls()).toEqual([["login"]]);
});

test("Cancel while the CLI is still being fetched: its download is told to stop, and nothing is started afterward", async () => {
  process.env.FAKE_LOGIN_MODE = "ok";
  let fetched: (() => void) | undefined;
  let signal: AbortSignal | undefined;
  l = login(
    (s) =>
      new Promise((r) => {
        signal = s;
        fetched = () => r({ cmd: process.execPath, args: [fake] });
      }),
  );
  const pending = l.signIn();
  await until(() => !!fetched);
  expect(signal?.aborted).toBe(false);
  l.cancel();
  expect(signal?.aborted).toBe(true);
  expect(l.state().signingIn).toBe(false);
  fetched?.();
  expect(await pending).toBe(false);
  await new Promise((r) => setTimeout(r, 300));
  expect(existsSync(process.env.FAKE_LOGIN_LOG as string)).toBe(false);
  expect(existsSync(tokenFile(home))).toBe(false);
});

test("Cancel, then at once a sign-in with a code: the new one runs", async () => {
  process.env.FAKE_LOGIN_MODE = "hang";
  l = login();
  const first = l.signIn();
  await until(() => !!l.state().url);
  l.cancel();
  const second = l.signIn({ code: true });
  await until(() => !!l.state().awaitingCode);
  l.submitCode("good");
  expect(await second).toBe(true);
  expect(await first).toBe(false);
  expect(l.state()).toEqual({ signingIn: false });
});

test("a logout that hangs is ended after its time", async () => {
  process.env.FAKE_LOGIN_MODE = "logoutHangs";
  l = login();
  const t0 = Date.now();
  await l.signOut();
  expect(Date.now() - t0).toBeLessThan(3000);
});

test("a sign-in with a code while the browser's runs takes its place", async () => {
  process.env.FAKE_LOGIN_MODE = "hang";
  l = login();
  const browser = l.signIn();
  await until(() => !!l.state().url);
  const withCode = l.signIn({ code: true });
  await until(() => !!l.state().awaitingCode);
  l.submitCode("good");
  expect(await withCode).toBe(true);
  expect(await browser).toBe(false);
});

test("a sign-in right after Sign out waits for it: the new token is not cleared", async () => {
  process.env.FAKE_LOGIN_MODE = "logoutSlow";
  l = login();
  const out = l.signOut();
  // The logout's CLI is started (slow) before the sign-in's mode is set.
  await until(() => existsSync(process.env.FAKE_LOGIN_LOG as string));
  process.env.FAKE_LOGIN_MODE = "ok";
  expect(await l.signIn()).toBe(true);
  await out;
  expect(existsSync(tokenFile(home))).toBe(true);
  expect(calls()).toEqual([["logout"], ["login"]]);
});

test("Sign out forgets a failure told before", async () => {
  process.env.FAKE_LOGIN_MODE = "refused";
  l = login();
  await l.signIn();
  expect(l.state().failed).toBeTruthy();
  await l.signOut();
  expect(l.state()).toEqual({ signingIn: false });
});

test("a sign-out that fails leaves no sign-in waiting on it stuck", async () => {
  process.env.FAKE_LOGIN_MODE = "ok";
  let first = true;
  l = login(async () => {
    if (first) {
      first = false;
      throw new Error("download failed");
    }
    return { cmd: process.execPath, args: [fake] };
  });
  const out = l.signOut();
  const signedIn = l.signIn();
  await expect(out).rejects.toThrow("download failed");
  expect(await signedIn).toBe(true);
  expect(l.state()).toEqual({ signingIn: false });
});

async function until(ok: () => boolean) {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 50));
  expect(ok()).toBe(true);
}

// Under Spaka's sandbox, as its sessions: a link they made in its home leads nowhere.
test.runIf(seatbeltAvailable())(
  "signing in runs under Spaka's sandbox: a link in its home to the maker's own .gemini gets no token",
  async () => {
    process.env.FAKE_LOGIN_MODE = "ok";
    // A folder of the maker's, as the sandbox sees one: outside the folders it lets write
    // (/var/tmp is neither /private/tmp nor /private/var/folders), removed after.
    const makers = mkdtempSync("/var/tmp/spaka-makers-gemini-");
    try {
      mkdirSync(home, { recursive: true });
      symlinkSync(makers, join(home, ".gemini"));
      l = new AgyLogin({
        command: async () => ({ cmd: process.execPath, args: [fake] }),
        home,
        sandbox: true,
        changed: () => states.push(l.state()),
      });
      expect(await l.signIn()).toBe(false);
      expect(existsSync(join(makers, "antigravity-cli", "antigravity-oauth-token"))).toBe(false);
      // The same sign-in, with its own .gemini: done.
      rmSync(join(home, ".gemini"));
      expect(await l.signIn()).toBe(true);
      expect(existsSync(tokenFile(home))).toBe(true);
    } finally {
      rmSync(makers, { recursive: true, force: true });
    }
  },
);

test.runIf(process.platform === "darwin")("a home that is a link which can't be removed starts nothing", () => {
  const target = join(dir, "elsewhere");
  mkdirSync(target);
  symlinkSync(target, home);
  execFileSync("/usr/bin/chflags", ["-h", "uchg", home]);
  try {
    expect(() => ensureHome(home)).toThrow(/is not a folder/);
  } finally {
    execFileSync("/usr/bin/chflags", ["-h", "nouchg", home]);
  }
});

// Q795: where there is no sandbox (Linux, Windows until slice 9), nothing is downloaded for a sign-in refused.
test.runIf(!seatbeltAvailable())("with no sandbox, signing in is refused before the CLI is downloaded", async () => {
  let fetched = false;
  l = new AgyLogin({
    command: async () => {
      fetched = true;
      return { cmd: process.execPath, args: [fake] };
    },
    home,
    sandbox: true,
    changed: () => states.push(l.state()),
  });
  expect(await l.signIn()).toBe(false);
  expect(fetched).toBe(false);
  expect(l.state().failed).toMatch(/sandbox/);
});

// Slice 9: on Windows, under Spaka's restricted token (ADR 0019). The fake signs in
// within its home; a write anywhere else, beside it in the same temporary folder, is refused.
test.runIf(process.platform === "win32")(
  "on Windows, signing in runs under Spaka's sandbox: its home written, nothing beside it",
  async () => {
    process.env.FAKE_LOGIN_MODE = "ok";
    mkdirSync(home, { recursive: true });
    // Its log where it may write.
    process.env.FAKE_LOGIN_LOG = join(home, "login.log");
    const tmp = join(dir, "tmp");
    const windows = { confine: windowsConfine(builtSandbox(), homedir(), {}, "antigravity"), tmp };
    l = new AgyLogin({
      command: async () => ({ cmd: process.execPath, args: [fake], readable: [dir] }),
      home,
      sandbox: true,
      place: windows,
      changed: () => states.push(l.state()),
    });
    expect(await l.signIn()).toBe(true);
    expect(existsSync(tokenFile(home))).toBe(true);
    // Beside its home, not granted: the same fake, asked to write there, can't.
    process.env.FAKE_LOGIN_LOG = join(dir, "outside.log");
    expect(await l.signIn()).toBe(false);
    expect(existsSync(join(dir, "outside.log"))).toBe(false);
    // Refused by the sandbox, not failed for another reason.
    expect(l.state().failed).toMatch(/EPERM|operation not permitted|denied/i);
  },
  120_000,
);
