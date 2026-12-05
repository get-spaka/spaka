import { expect, test } from "vitest";
import { header, imperative } from "./imperative.mjs";

test("a subject starting with a verb in the imperative passes (Q759)", () => {
  for (const subject of [
    "wait for the server process",
    "accept a changeset naming the template",
    "add Calends, a date poll",
    "process the pictures as they are",
    "focus the first field",
    "embed the fonts",
    "bring the submodule to 3b87bb3",
    "use Basecoat",
  ])
    expect(imperative(subject), subject).toBeUndefined();
});

test("an article, a pronoun or a conjugated verb first is refused, and says why (Q759)", () => {
  expect(imperative("a template's pull request check takes a changeset")).toMatch(/"a" is no verb/);
  expect(imperative("the submodule at get-spaka/templates main")).toMatch(/"the" is no verb/);
  expect(imperative("its retry starts without the last server")).toMatch(/"its" is no verb/);
  expect(imperative("waits for the server process")).toMatch(/"waits" is conjugated/);
  expect(imperative("changesets and conventional commits")).toMatch(/"changesets" is conjugated, or a plural/);
  expect(imperative("waited for the server")).toMatch(/"waited" is in the past/);
  expect(imperative("making the check steady")).toMatch(/"making" is a present participle/);
  expect(imperative("The reset")).toMatch(/verb in the imperative, "fix\(preview\): wait for …"/);
});

test("a header is a Conventional Commits line whose subject starts with a verb", () => {
  expect(header("fix(preview): wait for the server process")).toBeUndefined();
  expect(header("feat!: drop the old format")).toBeUndefined();
  expect(header("chore(templates): the submodule at main (3b87bb3)")).toMatch(/"the" is no verb/);
  expect(header("The submodule at main")).toMatch(/is no Conventional Commits line/);
});
