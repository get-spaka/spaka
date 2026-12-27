// The .deb's scripts and its AppArmor profile (apps/desktop/build/linux) are
// Spaka's own versions of electron-builder's.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

const desktop = join(import.meta.dirname, "../apps/desktop");
const builder = createRequire(createRequire(join(desktop, "package.json")).resolve("electron-builder"));
const templates = join(dirname(builder.resolve("app-builder-lib/package.json")), "templates/linux");
const linux = join(desktop, "build/linux");

test("electron-builder's scripts are the ones Spaka's were made from", () => {
  // One that changed: read what is new in it, bring it to Spaka's own when it matters, then write its sum here.
  const sums = Object.fromEntries(
    ["after-install.tpl", "after-remove.tpl", "apparmor-profile.tpl"].map((name) => [
      name,
      createHash("sha256")
        .update(readFileSync(join(templates, name)))
        .digest("hex"),
    ]),
  );
  expect(sums).toEqual({
    "after-install.tpl": "228d700c9698f3d879d03d395f40aa979ed0729d8b5a376b6fcf35a4a72c6006",
    "after-remove.tpl": "c454c4d77e217575bb5eb6c1dc13147c0be9ec193c41242bee8c8747e5d62801",
    "apparmor-profile.tpl": "602d133ff00bea2636778e10eb7981b51e96038d1fe398ac9a51790071f79699",
  });
});

test("the installation script is electron-builder's, then Spaka's repository", () => {
  const code = (file: string) =>
    readFileSync(file, "utf8")
      .replace(/^#.*\n/gm, "")
      .trim();
  expect(code(join(linux, "after-install.sh")).startsWith(code(join(templates, "after-install.tpl")))).toBe(true);
});

test("the scripts use no name electron-builder does not know", () => {
  for (const name of ["after-install.sh", "after-remove.sh"])
    for (const [, macro] of readFileSync(join(linux, name), "utf8").matchAll(/\$\{(\w+)\}/g))
      expect(["executable", "sanitizedProductName"], name).toContain(macro);
});

test("the key in the checkout, when there is one, is a public one", () => {
  const key = join(linux, "apt-key.asc");
  if (existsSync(key)) expect(readFileSync(key, "utf8")).toMatch(/^-----BEGIN PGP PUBLIC KEY BLOCK-----/);
});
