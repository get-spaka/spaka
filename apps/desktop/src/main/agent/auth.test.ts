// What AgentAuth tells of Claude's sign-in (#229): made, or only started, failed or cancelled.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { until } from "../test-wait";
import { AgentAuth, type Vault } from "./auth";

let dir: string;
let told: (boolean | undefined)[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-auth-"));
  told = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const vault: Vault = {
  encrypt: async (text) => Buffer.from(text),
  decrypt: async (data) => data.toString(),
};

/** The auth over a stand-in for Claude's binary: a shell script. */
function auth(script = "exit 0") {
  const binary = join(dir, "claude");
  writeFileSync(binary, `#!/bin/sh\n${script}\n`);
  chmodSync(binary, 0o755);
  return new AgentAuth({
    binary,
    env: () => ({ PATH: process.env.PATH ?? "" }),
    keyFile: join(dir, "key.bin"),
    vault,
    onChange: (made) => told.push(made),
  });
}

test("a key given is a sign-in made, a key removed is not", async () => {
  const a = auth();
  await a.load();
  a.setApiKey("sk-ant-x");
  a.setApiKey(null);
  await a.saved();
  expect(told).toEqual([true, false]);
});

// The stand-in is a shell script, which Windows does not start.
describe.skipIf(process.platform === "win32")("the binary's own sign-in", () => {
  test("is made when it finishes", async () => {
    auth("exit 0").signIn("claudeai");
    await until(() => told.length === 2);
    expect(told).toEqual([undefined, true]);
  });

  test("is not when it fails", async () => {
    auth("exit 1").signIn("claudeai");
    await until(() => told.length === 2);
    expect(told).toEqual([undefined, false]);
  });

  test("is not when it is cancelled", () => {
    const a = auth("exec sleep 60");
    a.signIn("claudeai");
    a.cancelSignIn();
    expect(told).toEqual([undefined, undefined]);
  });
});
