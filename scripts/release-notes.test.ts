import { expect, test } from "vitest";
import { APP, noteOf, releaseNotes } from "./release-notes.ts";

const changeset = (id: string, summary: string, name = APP) => ({ id, summary, releases: [{ name, type: "patch" }] });

test("a changeset's notes, as one line, with the type of its Conventional Commits line (Q757)", () => {
  expect(noteOf("feat(publish)!: a domain name\n\nNotes: Publish puts it\nat your domain.")).toEqual({
    type: "feat",
    note: "Publish puts it at your domain.",
  });
  expect(noteOf("fix: the reset waits\n\nmore detail")).toBeUndefined();
});

test("the notes go under New, Improved and Fixed, after what the file held; a change without notes stays out", () => {
  const notes = releaseNotes(
    [
      changeset("a", "fix(preview): reset\n\nNotes: The preview keeps your data."),
      changeset("b", "feat: domains\n\nNotes: Publish at your domain."),
      changeset("c", "refactor: inside, nothing seen"),
      changeset("d", "perf(gallery): quicker\n\nNotes: The gallery opens twice as fast."),
      changeset("e", "feat: the site's page\n\nNotes: Not the app's.", "@spaka/site"),
    ],
    "Our intro.\n",
  );
  expect(notes).toBe(
    "Our intro.\n\n## New\n\n- Publish at your domain.\n\n## Improved\n\n- The gallery opens twice as fast.\n\n## Fixed\n\n- The preview keeps your data.\n",
  );
});

test("a version without notes still says what it is", () => {
  expect(releaseNotes([changeset("c", "refactor: inside")])).toBe(
    "Changes inside the app alone: nothing you see or do is different.\n",
  );
});
