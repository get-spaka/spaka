// A Cloudflare Worker with Static Assets (Q175, Q187), set up the way
// Cloudflare advises today: wrangler.jsonc, the files of public/ served
// without waking the Worker, the Worker run first for /_data/ and /_spaka/,
// the records in D1 (created by the first deploy, its table by the
// migration), the management token a required secret. Node.js compatibility
// comes with the compatibility date: from 2026-08-04 on, Workers turn on
// nodejs_compat by default, for the npm packages a site may use one day.
import { PACKAGES_HEADERS, RECORDS_SCHEMA } from "@spaka/runtime";
import type { Builder } from "../builder.ts";
import {
  analyse,
  envValue,
  Output,
  reasonLine,
  secretLines,
  serverOf,
  slug,
  writeEnv,
  writePublishedSite,
} from "../shared.ts";

/** The wrangler the export installs, the one Spaka is tested with. */
export const WRANGLER_VERSION = "4.160.1";
/** The first compatibility date with nodejs_compat on by default. */
export const NODE_COMPAT_DATE = "2026-08-04";

/**
 * The newest compatibility date the runtime of that wrangler knows (its
 * workerd's): a later one stops `wrangler dev` from starting the Worker. It
 * moves with WRANGLER_VERSION.
 */
export const NEWEST_COMPAT_DATE = "2026-11-10";

/** Today's date, kept between the two above. */
export function compatibilityDate(today: Date): string {
  const day = today.toISOString().slice(0, 10);
  if (day < NODE_COMPAT_DATE) return NODE_COMPAT_DATE;
  return day > NEWEST_COMPAT_DATE ? NEWEST_COMPAT_DATE : day;
}

/**
 * The database id the first deploy wrote into an earlier export's
 * wrangler.jsonc, kept by the next export into the same folder.
 */
export function databaseIdIn(config: string | undefined): string | undefined {
  const id = config && /"database_id"\s*:\s*"([^"]+)"/.exec(config)?.[1];
  return id || undefined;
}

export function wranglerConfig(
  name: string,
  date: string,
  databaseId?: string,
  secrets: string[] = [],
  trigger?: string,
): string {
  return `// Spaka's Cloudflare export: see README.md.
${JSON.stringify(
  {
    $schema: "./node_modules/wrangler/config-schema.json",
    name,
    main: "worker.mjs",
    compatibility_date: date,
    assets: { directory: "./public", run_worker_first: ["/_data/*", "/_spaka/*"] },
    // Without database_id, the first deploy creates the database and writes it here.
    d1_databases: [
      {
        binding: "DB",
        database_name: `${name}-records`,
        ...(databaseId ? { database_id: databaseId } : {}),
        migrations_dir: "migrations",
      },
    ],
    secrets: { required: ["SPAKA_TOKEN", ...secrets] },
    // Each minute a scheduled task may be due, in UTC: the Worker runs those due in their zone (Q637).
    ...(trigger ? { triggers: { crons: [trigger] } } : {}),
    observability: { enabled: true },
  },
  null,
  2,
)}
`;
}

/** A migration's name as D1's file names it, after its number: 0001-places.sql is places. */
function d1Name(name: string): string {
  const bare = name
    .replace(/\.sql$/i, "")
    .replace(/^\d+[-_.]?/, "")
    .replace(/[^\w-]+/g, "-");
  return bare || "migration";
}

const guide = (name: string, tasks: boolean) => `# Putting ${name} online with Cloudflare

This folder is a Cloudflare Worker: \`worker.mjs\` answers the pages, the forms
and Spaka's management API; \`public/\` holds the files Cloudflare serves as
they are; \`site.json\` holds the pages and data. What visitors send is kept in
a D1 database, \`${name}-records\`.

You need Node.js and a Cloudflare account (the free plan is enough).

1. Install wrangler, Cloudflare's tool, and sign in:

       npm install
       npx wrangler login

2. Deploy. \`npm run deploy\` also gives the Worker the website's management
   token and its secrets, which Spaka wrote into \`.env\` (keep that file
   private: git leaves it out). The first deploy creates the database and writes its id into
   wrangler.jsonc: keep this folder, and export into it next time.

       npm run deploy

3. Create the database's tables (the records', then those of the site's
   server modules, from \`migrations/\`; it applies each one once):

       npx wrangler d1 migrations apply DB --remote

4. Give the site's address (\`https://${name}.<your-subdomain>.workers.dev\`)
   in the website's settings in Spaka, to see what visitors sent.

## Your own domain name

Cloudflare has to manage the domain name. Add it to your Cloudflare account,
then, on the website of the registrar it was bought from, replace the domain's
name servers with the two Cloudflare gives you. That change takes from a few
minutes to a few hours.

Then, in Cloudflare, open the Worker, its settings, and add a custom domain:
Cloudflare creates the DNS record and the HTTPS certificate by itself. Give
the new address in the website's settings in Spaka.

To try it on this machine first: \`npx wrangler d1 migrations apply DB --local\`,
then \`npm run dev\`. It uses the test token in \`.dev.vars\`.${
  tasks
    ? `

## Its scheduled tasks

Cloudflare wakes the Worker at the minutes \`triggers\` gives in
wrangler.jsonc (in UTC), and it runs the tasks due then, each in the time
zone \`site.json\` gives it. To try them on this machine, run
\`npx wrangler dev --test-scheduled\`, then open
http://localhost:8787/__scheduled: the tasks due at that minute run.`
    : ""
}
`;

export const cloudflareBuilder: Builder = {
  id: "cloudflare",
  kind: "worker",
  server: "worker.mjs",
  needs: { managementToken: true, formServices: false },
  // Workers have no folder to write files in (Q524, Q528).
  supports: (needs) => ({ refused: [], limits: needs.writesFiles.map((file) => ({ kind: "writes-files", file })) }),
  async build(project, options, io) {
    const out = new Output(options.outDir);
    const name = slug(project.name);
    const earlier = options.earlier?.wranglerConfig;
    const needs = options.needs ?? (await analyse(project, options.server?.host));
    const { server, ...site } = await writePublishedSite(project, options, out, "worker.mjs", io);
    const secrets = secretLines(options.server?.secrets).given;
    out.write(
      "wrangler.jsonc",
      wranglerConfig(
        name,
        compatibilityDate(options.today ?? new Date()),
        databaseIdIn(earlier),
        secrets.map((s) => s.name),
        server?.trigger,
      ),
    );
    out.write(
      "package.json",
      `${JSON.stringify(
        {
          name,
          private: true,
          type: "module",
          scripts: { dev: "wrangler dev", deploy: "wrangler deploy --secrets-file .env" },
          devDependencies: { wrangler: WRANGLER_VERSION },
        },
        null,
        2,
      )}\n`,
    );
    // Wrangler reads it from public/ and sends it with the assets, never as one (Q744).
    out.write("public/_headers", PACKAGES_HEADERS);
    out.write("migrations/0001_records.sql", RECORDS_SCHEMA);
    // The server modules' migrations after it, in their order (Q515): D1 applies each once.
    const { migrations } = serverOf(project);
    for (const [i, m] of migrations.entries())
      out.write(`migrations/${String(i + 2).padStart(4, "0")}_${d1Name(m.name)}.sql`, m.sql);
    site.warnings.push(...cloudflareBuilder.supports(needs).limits.map(reasonLine));
    const local = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
    out.write(
      ".dev.vars",
      `# A token for trying the site on this machine only.\nSPAKA_TOKEN=${local}\n${secrets.map((s) => `${s.name}=${envValue(s.value)}\n`).join("")}`,
    );
    writeEnv(out, options.managementToken, options.earlier?.env, [], options.server?.secrets);
    out.write(".gitignore", "node_modules/\n.wrangler/\n.dev.vars\n.env\n");
    out.write("README.md", guide(name, !!server?.tasks?.length));
    return { ...site, kind: "worker", dir: options.outDir, files: out.files, manifest: out.manifest, name };
  },
  guide: () => [
    { id: "install", command: "npm install" },
    { id: "login", command: "npx wrangler login" },
    { id: "deploy", command: "npm run deploy" },
    { id: "migrate", command: "npx wrangler d1 migrations apply DB --remote" },
    { id: "address" },
  ],
};
