import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { hasDarkMode, readTheme, themeColors, writeTheme } from "./theme-file";

const agentTheme = `@import url("https://fonts.googleapis.com/css2?family=Fraunces&display=swap");

/* Chez Margot: warm, floury */
:root {
  --theme-color-primary: #9a3412;
  --theme-color-primary-content: #fff7ed;
  --theme-color-surface: #fffbeb; /* cream */
  --theme-font-heading: "Fraunces", Georgia, serif;
  --theme-radius: 0.75rem;
  --shadow-soft: 0 1px 2px rgb(0 0 0 / .1);
}

.hero-title { letter-spacing: -0.02em; }
`;

test("the core values are read from the theme's :root, comments and other variables aside", () => {
  expect(readTheme(agentTheme)).toEqual({
    "--theme-color-primary": "#9a3412",
    "--theme-color-primary-content": "#fff7ed",
    "--theme-color-surface": "#fffbeb",
    "--theme-font-heading": '"Fraunces", Georgia, serif',
    "--theme-radius": "0.75rem",
  });
  expect(readTheme("")).toEqual({});
});

test("values are changed where they are written; everything else stays as it was", () => {
  const out = writeTheme(agentTheme, { "--theme-color-primary": "#166534", "--theme-color-surface": "#fafaf9" });
  expect(out).toBe(
    agentTheme
      .replace("#9a3412", "#166534")
      .replace("--theme-color-surface: #fffbeb;", "--theme-color-surface: #fafaf9;"),
  );
  expect(writeTheme(agentTheme, { "--theme-color-primary": "#9a3412" })).toBe(agentTheme);
});

test("a value the theme lacks is added at the end of its block, with its indentation", () => {
  const out = writeTheme(agentTheme, { "--theme-color-accent": "#4d7c0f" });
  expect(out).toContain("  --shadow-soft: 0 1px 2px rgb(0 0 0 / .1);\n  --theme-color-accent: #4d7c0f;\n}");
  expect(readTheme(out)["--theme-color-accent"]).toBe("#4d7c0f");
  // A last declaration without its semicolon gets one.
  expect(writeTheme(":root { --theme-radius: 1rem }", { "--theme-color-text": "#111" })).toBe(
    ":root { --theme-radius: 1rem;\n  --theme-color-text: #111; }",
  );
  // Only the core values are written.
  expect(writeTheme(agentTheme, { "--evil": "x" } as never)).toBe(agentTheme);
});

test("with no :root yet, one is written", () => {
  expect(writeTheme("", { "--theme-radius": "1rem" })).toBe(":root {\n  --theme-radius: 1rem;\n}\n");
  expect(writeTheme(".a{}", { "--theme-radius": "1rem" })).toBe(".a{}\n\n:root {\n  --theme-radius: 1rem;\n}\n");
});

test("on a theme the agent wrote in a real run, reading and writing round-trips", () => {
  // The theme Claude wrote in the live-generation spike's run A-business-5.
  const css = readFileSync(join(__dirname, "fixtures/agent-written-theme.css"), "utf8");
  const values = readTheme(css);
  expect(Object.keys(values).length).toBeGreaterThanOrEqual(12);
  expect(writeTheme(css, values)).toBe(css);
  const changed = writeTheme(css, { "--theme-color-primary": "#123456" });
  expect(readTheme(changed)).toEqual({ ...values, "--theme-color-primary": "#123456" });
  expect(changed.length - css.length).toBe("#123456".length - values["--theme-color-primary"]!.length);
});

test("a theme's colours alone, or nothing when it has none", () => {
  const colors = themeColors(agentTheme)!;
  expect(Object.keys(colors).length).toBeGreaterThan(0);
  expect(Object.keys(colors).every((n) => n.startsWith("--theme-color-"))).toBe(true);
  expect(themeColors(":root { --theme-radius: 1rem; }")).toBeUndefined();
  expect(themeColors(undefined)).toBeUndefined();
});

const lightAndDark = `${agentTheme}
:root[data-spaka-mode="dark"] {
  --theme-color-primary: #fb923c;
  --theme-color-surface: #1c1410;
}
`;

test("a site with Light & dark has a dark block; one written in a comment does not count (Q564)", () => {
  expect(hasDarkMode(lightAndDark)).toBe(true);
  expect(hasDarkMode(agentTheme)).toBe(false);
  expect(hasDarkMode(`${agentTheme}/* :root[data-spaka-mode="dark"] { } */`)).toBe(false);
  expect(hasDarkMode(undefined)).toBe(false);
});

test("the light mode reads :root alone; the dark mode, the dark block's colors over the shared values (Q567)", () => {
  expect(readTheme(lightAndDark)).toEqual(readTheme(agentTheme));
  expect(readTheme(lightAndDark, "dark")).toEqual({
    ...readTheme(agentTheme),
    "--theme-color-primary": "#fb923c",
    "--theme-color-surface": "#1c1410",
  });
  // A dark mode with no block yet shows the light colors, to start from.
  expect(readTheme(agentTheme, "dark")).toEqual(readTheme(agentTheme));
  expect(themeColors(lightAndDark, "dark")?.["--theme-color-surface"]).toBe("#1c1410");
});

test("in the dark mode, colors go to the dark block and the shape and fonts to :root", () => {
  const out = writeTheme(
    lightAndDark,
    {
      "--theme-color-primary": "#f97316",
      "--theme-color-text": "#f5ede4",
      "--theme-radius": "1rem",
    },
    "dark",
  );
  expect(out).toBe(
    lightAndDark
      .replace("#fb923c", "#f97316")
      .replace("--theme-color-surface: #1c1410;", "--theme-color-surface: #1c1410;\n  --theme-color-text: #f5ede4;")
      .replace("--theme-radius: 0.75rem;", "--theme-radius: 1rem;"),
  );
  // The light colors are left as they were.
  expect(readTheme(out)["--theme-color-primary"]).toBe("#9a3412");
  // In the light mode, nothing reaches the dark block.
  expect(
    readTheme(writeTheme(lightAndDark, { "--theme-color-primary": "#000000" }), "dark")["--theme-color-primary"],
  ).toBe("#fb923c");
});

test("the first dark color writes the dark block at the end of the file", () => {
  const out = writeTheme(agentTheme, { "--theme-color-surface": "#111111", "--theme-radius": "0.75rem" }, "dark");
  expect(out).toBe(`${agentTheme}\n:root[data-spaka-mode="dark"] {\n  --theme-color-surface: #111111;\n}\n`);
  expect(hasDarkMode(out)).toBe(true);
  // Shared values alone write no dark block.
  expect(writeTheme(agentTheme, { "--theme-radius": "1rem" }, "dark")).not.toContain("data-spaka-mode");
});
