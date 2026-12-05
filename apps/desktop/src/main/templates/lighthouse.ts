// `pnpm lighthouse:templates [folder…]` (lighthouse plan, slices 0 and 9):
// each template published with the app's own code as a Node export, without
// seeds as a real publish has none, served by its own server.mjs, and its home
// page measured by Lighthouse, on a phone then on a desktop. A table of the
// scores, the layout shift and the largest paint, the audits that fail and the
// console's errors; `--json <file>` keeps the measures, `--against <file>`
// says how far each score moved since such a file, `--reports <folder>` keeps
// Lighthouse's own reports there.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { exportPlace, startPreview, type TestRunner, writeProject } from "./app-tests";
import { readTemplateFolder } from "./reader";

const LIGHTHOUSE = "lighthouse@13.6.0";
const FORMS = ["mobile", "desktop"] as const;
type Form = (typeof FORMS)[number];
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"] as const;

/** One page measured in one form. */
export type Measure = {
  scores: Record<(typeof CATEGORIES)[number], number>;
  cls: number;
  lcp: number;
  /** The audits under 0.9, by category: an accessibility rule, a performance insight. */
  failing: string[];
  /** What the page's console said as errors. */
  errors: string[];
  /** The elements an accessibility or best-practices audit fails on: where, and why. */
  nodes?: { audit: string; selector: string; why: string }[];
};
export type Measures = Record<string, Partial<Record<Form, Measure>> & { error?: string }>;

type Audit = {
  id: string;
  score: number | null;
  scoreDisplayMode: string;
  numericValue?: number;
  details?: {
    items?: {
      description?: string;
      source?: string;
      url?: string;
      node?: { selector?: string; snippet?: string; explanation?: string };
    }[];
  };
};
type Report = {
  categories: Record<string, { score: number | null; auditRefs: { id: string }[] }>;
  audits: Record<string, Audit>;
};

/** A Lighthouse report read into a measure. */
export function measureOf(report: Report): Measure {
  const scores = Object.fromEntries(
    CATEGORIES.map((c) => [c, Math.round((report.categories[c]?.score ?? 0) * 100)]),
  ) as Measure["scores"];
  const failing: string[] = [];
  for (const category of CATEGORIES)
    for (const { id } of report.categories[category]?.auditRefs ?? []) {
      const audit = report.audits[id];
      if (!audit || audit.score === null || audit.score >= 0.9) continue;
      // Performance's metrics are in the score already: its insights alone.
      if (category === "performance" && audit.scoreDisplayMode !== "metricSavings") continue;
      if (!failing.includes(id)) failing.push(id);
    }
  const errors = (report.audits["errors-in-console"]?.details?.items ?? []).map((item) =>
    `${item.source ?? "console"}: ${item.description ?? item.url ?? ""}`.slice(0, 200),
  );
  const nodes: NonNullable<Measure["nodes"]> = [];
  for (const id of failing.filter((id) => report.audits[id]?.scoreDisplayMode !== "metricSavings"))
    for (const item of report.audits[id]?.details?.items ?? [])
      if (item.node?.selector)
        nodes.push({
          audit: id,
          selector: item.node.selector,
          why: (item.node.explanation ?? item.node.snippet ?? "").replace(/\s+/g, " ").slice(0, 300),
        });
  return {
    scores,
    nodes,
    cls: report.audits["cumulative-layout-shift"]?.numericValue ?? 0,
    lcp: report.audits["largest-contentful-paint"]?.numericValue ?? 0,
    failing,
    errors,
  };
}

const usage =
  "Usage: pnpm lighthouse:templates [template folder…] [--json <file>] [--against <file>] [--out <file.md>] [--reports <folder>]";

export async function lighthouseMain(args: string[], runner: TestRunner, allTemplates: string[]): Promise<number> {
  const option = (name: string) => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const valued = new Set(["--json", "--against", "--out", "--reports"].flatMap((n) => [n, option(n)]));
  const targets = args.filter((a) => !a.startsWith("--") && !valued.has(a));
  const folders = (targets.length ? targets : allTemplates).map((t) => resolve(t));
  const missing = folders.find((f) => !existsSync(join(f, "template.json")));
  if (missing) {
    console.error(`${missing} is not a template's folder.\n${usage}`);
    return 2;
  }
  const against = option("--against");
  const before: Measures | undefined = against ? JSON.parse(readFileSync(against, "utf8")) : undefined;
  const measures: Measures = {};
  for (const folder of folders) {
    const id = basename(folder);
    console.log(`\n── ${id} ──`);
    try {
      measures[id] = await measureTemplate(folder, runner, option("--reports"));
    } catch (error) {
      measures[id] = { error: error instanceof Error ? error.message : String(error) };
      console.error(`✗ ${id}: ${measures[id].error}`);
    }
  }
  const json = option("--json");
  if (json) writeFileSync(json, `${JSON.stringify(measures, null, 2)}\n`);
  const table = measuresTable(measures, before);
  const out = option("--out");
  if (out) writeFileSync(out, table);
  console.log(`\n${table}`);
  return Object.values(measures).some((m) => m.error) ? 1 : 0;
}

async function measureTemplate(folder: string, runner: TestRunner, reports?: string) {
  const work = mkdtempSync(join(tmpdir(), "spaka-lighthouse-"));
  const project = join(work, "site");
  let preview: ReturnType<typeof startPreview> | undefined;
  let started: Awaited<ReturnType<typeof exportPlace>> | undefined;
  try {
    await writeProject(readTemplateFolder(folder), project, runner);
    // The preview's server modules give the export its loads, as when the app publishes.
    preview = startPreview(project, work, runner);
    started = await exportPlace("node", project, work, runner, preview.server, { withSeeds: false });
    // Once before measuring: the first answer warms the server's own caches, as a visited site's are.
    await fetch(started.url).then((r) => r.arrayBuffer());
    const measured: Partial<Record<Form, Measure>> = {};
    for (const form of FORMS) {
      const report = join(work, `${form}.json`);
      await lighthouse(started.url, form, report);
      measured[form] = measureOf(JSON.parse(readFileSync(report, "utf8")));
      if (reports) {
        mkdirSync(reports, { recursive: true });
        copyFileSync(report, join(reports, `${basename(folder)}.${form}.json`));
      }
      const m = measured[form];
      console.log(`  ${form}: ${CATEGORIES.map((c) => m.scores[c]).join(" / ")}, CLS ${m.cls.toFixed(3)}`);
    }
    return measured;
  } finally {
    await started?.stop();
    preview?.server?.stop();
    preview?.http.stop();
    rmSync(work, { recursive: true, force: true });
  }
}

/** Lighthouse run once on the page, its Chrome headless, its report written as JSON. */
function lighthouse(url: string, form: Form, file: string): Promise<void> {
  const args = [
    "--yes",
    LIGHTHOUSE,
    url,
    "--chrome-flags=--headless=new",
    "--output=json",
    "--quiet",
    `--output-path=${file}`,
    ...(form === "desktop" ? ["--preset=desktop"] : []),
  ];
  return new Promise((done, fail) => {
    const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", args, {
      stdio: ["ignore", "ignore", "pipe"],
      shell: process.platform === "win32",
    });
    let said = "";
    child.stderr.on("data", (chunk) => {
      said = `${said}${chunk}`.slice(-2000);
    });
    child.once("error", fail);
    child.once("exit", (code) =>
      code === 0 && existsSync(file) ? done() : fail(new Error(`Lighthouse stopped (${code}): ${said.trim()}`)),
    );
  });
}

/** The measures as a Markdown table, each score's move since `before` beside it. */
export function measuresTable(measures: Measures, before?: Measures): string {
  const score = (id: string, form: Form) => {
    const now = measures[id]?.[form];
    if (!now) return "—";
    const then = before?.[id]?.[form];
    return CATEGORIES.map((c) => {
      const delta = then ? now.scores[c] - then.scores[c] : 0;
      return delta ? `${now.scores[c]} (${delta > 0 ? "+" : ""}${delta})` : String(now.scores[c]);
    }).join(" / ");
  };
  const metric = (id: string, pick: (m: Measure) => string) =>
    FORMS.map((form) => {
      const m = measures[id]?.[form];
      return m ? pick(m) : "—";
    }).join(" / ");
  const rows = Object.entries(measures).map(([id, measured]) => {
    if (measured.error) return `| ${id} | ✗ ${measured.error.split("\n")[0]} | | | | | |`;
    const failing = [...new Set(FORMS.flatMap((f) => measured[f]?.failing ?? []))].join(", ");
    const errors = new Set(FORMS.flatMap((f) => measured[f]?.errors ?? [])).size;
    return `| ${id} | ${score(id, "mobile")} | ${score(id, "desktop")} | ${metric(id, (m) => m.cls.toFixed(3))} | ${metric(id, (m) => `${(m.lcp / 1000).toFixed(1)} s`)} | ${errors || ""} | ${failing} |`;
  });
  const mean = (form: Form, category: (typeof CATEGORIES)[number]) => {
    const all = Object.values(measures).flatMap((m) => (m[form] ? [m[form].scores[category]] : []));
    return all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(1) : "—";
  };
  return [
    "P = performance, A = accessibility, BP = best practices, SEO; CLS and LCP mobile / desktop (the phone is throttled).",
    "",
    "| Template | Mobile P / A / BP / SEO | Desktop P / A / BP / SEO | CLS | LCP | Console errors | Failing audits |",
    "|---|---|---|---|---|---|---|",
    ...rows,
    `| **mean** | ${CATEGORIES.map((c) => mean("mobile", c)).join(" / ")} | ${CATEGORIES.map((c) => mean("desktop", c)).join(" / ")} | | | | |`,
    "",
  ].join("\n");
}
