// The e-mails the preview kept (Q660): read from what a module gave, kept per
// website newest first, the oldest let go, cleared.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { outboxMail } from "@spaka/runtime/node";
import { afterEach, expect, test } from "vitest";
import { Outbox } from "./outbox";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

test("an e-mail as a module gave it: recipients, a subject, a text or HTML, bounded", () => {
  expect(
    outboxMail({
      from: " Studio <hello@true-line.spaka.page> ",
      to: "anne@example.com",
      subject: "Your fitting",
      text: "See you Tuesday.",
      replyTo: "",
      other: 1,
    }),
  ).toEqual({
    from: "Studio <hello@true-line.spaka.page>",
    to: ["anne@example.com"],
    subject: "Your fitting",
    text: "See you Tuesday.",
  });
  expect(outboxMail({ to: ["a@x.com", "", 3, "b@x.com"], subject: "S", html: "<p>Hi</p>" })).toEqual({
    to: ["a@x.com", "b@x.com"],
    subject: "S",
    html: "<p>Hi</p>",
  });
  for (const wrong of [
    undefined,
    "mail",
    { to: [], subject: "S", text: "t" },
    { to: "a@x.com", subject: " ", text: "t" },
    { to: "a@x.com", subject: "S" },
    { to: "a@x.com", subject: "S", html: "x".repeat(256 * 1024 + 1) },
  ])
    expect(outboxMail(wrong)).toBeUndefined();
});

test("kept per website, newest first, at most a hundred, cleared", () => {
  const data = mkdtempSync(join(tmpdir(), "spaka-outbox-"));
  made.push(data);
  const outbox = new Outbox((id) => {
    const dir = join(data, id);
    mkdirSync(dir, { recursive: true });
    return dir;
  });
  expect(outbox.list("p1")).toEqual([]);
  const first = outbox.keep("p1", { to: ["a@x.com"], subject: "One", text: "1" }, new Date("2026-12-03T10:00:00Z"));
  outbox.keep("p1", { to: ["b@x.com"], subject: "Two", text: "2" }, new Date("2026-12-03T10:01:00Z"));
  expect(first).toMatchObject({ subject: "One", at: "2026-12-03T10:00:00.000Z" });
  expect(outbox.list("p1").map((m) => m.subject)).toEqual(["Two", "One"]);
  expect(outbox.list("p2")).toEqual([]);
  for (let i = 0; i < 120; i++) outbox.keep("p1", { to: ["c@x.com"], subject: `M${i}`, text: "m" });
  expect(outbox.list("p1")).toHaveLength(100);
  expect(outbox.list("p1")[0]!.subject).toBe("M119");
  outbox.clear("p1");
  expect(outbox.list("p1")).toEqual([]);
});
