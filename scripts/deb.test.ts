// The .deb's removal script and its AppArmor profile (apps/desktop/build/linux)
// are Spaka's own versions of electron-builder's, whose installation script puts
// the profile in place.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

const desktop = join(import.meta.dirname, "../apps/desktop");
const builder = createRequire(createRequire(join(desktop, "package.json")).resolve("electron-builder"));
const templates = join(dirname(builder.resolve("app-builder-lib/package.json")), "templates/linux");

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
