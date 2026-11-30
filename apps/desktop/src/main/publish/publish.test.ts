import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SiteBundle } from "@spaka/builder";
import { afterEach, beforeEach, expect, test } from "vitest";
import { publishChoices, publishProject } from "./publish";
import type { HostingService } from "./services/service";

let root: string;
let project: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "spaka-publish-"));
  project = join(root, "project");
  mkdirSync(join(project, "pages"), { recursive: true });
  mkdirSync(join(project, "data", "guestbook"), { recursive: true });
  writeFileSync(join(project, "pages", "index.liquid"), "<html><head><title>Home</title></head><body>Hi</body></html>");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** A service that keeps what it is given, and checks the bundle is still there when it is. */
const keeping = (accepts: SiteBundle["kind"][] = ["static", "node", "worker"]) => {
  const got: { bundle?: SiteBundle; index?: string; env?: string } = {};
  const service: HostingService = {
    id: "test",
    accepts,
    earlier: async () => ({ env: "SPAKA_DOMAIN=example.com\n" }),
    deploy: async (bundle, place) => {
      got.bundle = bundle;
      const read = (file: string) =>
        existsSync(join(bundle.dir, file)) ? readFileSync(join(bundle.dir, file), "utf8") : undefined;
      got.index = read("index.html") ?? read("public/index.html") ?? "";
      const env = read(".env");
      if (env !== undefined) got.env = env;
      return { place, at: "now", manifest: "print" };
    },
  };
  return { service, got };
};

const options = (service: HostingService, builder = "static") => ({
  builder,
  service,
  place: { service: service.id, id: "somewhere" },
  buildDir: join(root, "build"),
  name: "Chez Margot",
  hostsDir: root,
  managementToken: () => "token",
});

test("the bundle is built in the app's working folder, handed to the service, then removed", async () => {
  const { service, got } = keeping();
  const result = await publishProject(project, options(service));
  expect(got.bundle?.kind).toBe("static");
  expect(got.bundle?.dir).toBe(join(root, "build"));
  expect(got.index).toContain("Hi");
  expect(existsSync(join(root, "build"))).toBe(false);
  expect(result).toMatchObject({
    folder: "somewhere",
    builder: "static",
    pages: ["/"],
    deployment: { manifest: "print" },
  });
  expect(result.guide.map((s) => s.id)).toContain("drop");
});

test("what the earlier bundle left is given to a builder that keeps it (Q556)", async () => {
  writeFileSync(join(root, "server.mjs"), "// the server");
  const { service, got } = keeping();
  await publishProject(project, options(service, "node"));
  expect(got.bundle?.kind).toBe("node");
  expect(got.env).toMatch(/^SPAKA_TOKEN=token$/m);
  expect(got.env).toMatch(/^SPAKA_DOMAIN=example.com$/m);
});

test("a service that does not take the builder's kind, or a builder that refuses the website, publishes nothing", async () => {
  const { service } = keeping(["node"]);
  await expect(publishProject(project, options(service))).rejects.toThrow(
    "The test hosting service does not take a static bundle.",
  );
  writeFileSync(
    join(project, "data", "guestbook", "_datasource.yaml"),
    "label: Guestbook\ncollected: true\nfields:\n  - name: name\n    kind: text\n",
  );
  writeFileSync(join(project, "pages", "index.liquid"), "{% for e in data.guestbook %}<p>{{ e.name }}</p>{% endfor %}");
  expect((await publishChoices(project, "Chez Margot")).choices.find((c) => c.id === "static")?.refused).toEqual([
    "guestbook",
  ]);
  await expect(publishProject(project, options(keeping().service))).rejects.toThrow(/cannot show what visitors send/);
  expect(existsSync(join(root, "build"))).toBe(false);
});
