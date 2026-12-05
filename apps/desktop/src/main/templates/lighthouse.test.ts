// lighthouse:templates' reading of a report and its table (lighthouse plan, slice 9).
import { describe, expect, it } from "vitest";
import { type Measure, measureOf, measuresTable } from "./lighthouse";

const report = {
  categories: {
    performance: { score: 0.93, auditRefs: [{ id: "largest-contentful-paint" }, { id: "image-delivery-insight" }] },
    accessibility: { score: 0.96, auditRefs: [{ id: "color-contrast" }, { id: "image-alt" }] },
    "best-practices": { score: 1, auditRefs: [{ id: "errors-in-console" }] },
    seo: { score: 1, auditRefs: [] },
  },
  audits: {
    "largest-contentful-paint": { id: "x", score: 0.5, scoreDisplayMode: "numeric", numericValue: 3210 },
    "cumulative-layout-shift": { id: "x", score: 1, scoreDisplayMode: "numeric", numericValue: 0.014 },
    "image-delivery-insight": { id: "x", score: 0.5, scoreDisplayMode: "metricSavings" },
    "color-contrast": {
      id: "x",
      score: 0,
      scoreDisplayMode: "binary",
      details: { items: [{ node: { selector: "p.label", explanation: "Fix:  ratio 3.2" } }] },
    },
    "image-alt": { id: "x", score: 1, scoreDisplayMode: "binary" },
    "errors-in-console": {
      id: "x",
      score: 0,
      scoreDisplayMode: "binary",
      details: { items: [{ source: "exception", description: "TypeError: x is undefined" }] },
    },
  },
};

describe("measureOf", () => {
  it("reads the scores, the metrics, the failing audits and their elements, but not performance's metrics, and the console", () => {
    expect(measureOf(report)).toEqual({
      scores: { performance: 93, accessibility: 96, "best-practices": 100, seo: 100 },
      cls: 0.014,
      lcp: 3210,
      failing: ["image-delivery-insight", "color-contrast", "errors-in-console"],
      errors: ["exception: TypeError: x is undefined"],
      nodes: [{ audit: "color-contrast", selector: "p.label", why: "Fix: ratio 3.2" }],
    });
  });
});

describe("measuresTable", () => {
  const measure = (performance: number): Measure => ({
    scores: { performance, accessibility: 96, "best-practices": 100, seo: 100 },
    cls: 0.01,
    lcp: 1500,
    failing: [],
    errors: [],
  });

  it("says how far each score moved since an earlier measure", () => {
    const table = measuresTable(
      { swash: { mobile: measure(93), desktop: measure(100) } },
      { swash: { mobile: measure(98), desktop: measure(94) } },
    );
    expect(table).toContain("| swash | 93 (-5) / 96 / 100 / 100 | 100 (+6) / 96 / 100 / 100 |");
  });

  it("gives a template that failed its line", () => {
    expect(measuresTable({ linen: { error: "It stopped (1).\nmore" } })).toContain("| linen | ✗ It stopped (1). |");
  });
});
