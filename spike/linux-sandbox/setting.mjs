// The places every probe shares: a project in the home, a secret beside it, a process and a socket of the maker's outside.
import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { filterFile } from "./app/confine.mjs";

export const here = dirname(fileURLToPath(import.meta.url));
export const home = homedir();
export const APP = "/opt/Spaka/spaka";
export const OURS = "/opt/Spaka/resources/sandbox/bwrap";
export const data = join(home, ".config", "SpakaSpike");
export const project = join(home, "Documents", "Spaka", "site");
export const tmp = join(data, "tmp");
export const bin = join(data, "bin");
export const secret = join(home, "secret.txt");
export const ABSTRACT = "spaka-spike";

for (const dir of [project, tmp, bin, join(project, "node_modules", "pkg")]) mkdirSync(dir, { recursive: true });
writeFileSync(secret, "the maker's file");
// A link in the project to the home, as an agent could make.
rmSync(join(project, "leak"), { force: true });
symlinkSync(home, join(project, "leak"));
writeFileSync(join(bin, "node"), `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${APP} "$@"\n`);
chmodSync(join(bin, "node"), 0o755);
export const filter = filterFile(data);

export const outside = spawn("sleep", ["900"], { env: { SPAKA_FAKE_KEY: "1" }, stdio: "ignore" });
const server = createServer((s) => s.end()).listen(`\0${ABSTRACT}`);
export function end() {
  outside.kill();
  server.close();
  rmSync(secret, { force: true });
}

export const env = {
  ...process.env,
  PATH: `${bin}:${process.env.PATH}`,
  REAL_HOME: home,
};
export const probeArgs = [join(here, "app/probe.sh"), secret, String(outside.pid), ABSTRACT];
