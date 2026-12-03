import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Datasources } from "@spaka/runtime";
import { afterEach, expect, test } from "vitest";
import { TestRecordStore } from "./test-records";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const withFields = (...names: string[]) =>
  ({
    definition: () => ({ definition: { body: "answer", fields: names.map((name) => ({ name })) } }),
  }) as unknown as Datasources;

test("a record added keeps its field named status, its review written apart (Q691)", async () => {
  const root = mkdtempSync(join(tmpdir(), "spaka-test-records-"));
  made.push(root);
  const store = new TestRecordStore(
    root,
    () => withFields("name", "status", "answer"),
    () => {},
  );
  const fields = { name: "Ivo", status: "waiting", answer: "Bikes." };
  await store.add("registrations", {
    id: "2026-12-08-1020-a1b2",
    submitted: "2026-12-08T15:20:00Z",
    status: "published",
    fields,
  });
  await store.add("registrations", {
    id: "2026-12-08-1021-c3d4",
    submitted: "2026-12-08T15:21:00Z",
    status: "pending",
    fields,
  });
  const text = readFileSync(join(root, ".spaka/test-records/registrations/2026-12-08-1021-c3d4.md"), "utf8");
  expect(text).toContain("status: waiting");
  expect(text).toContain("review: pending");
  const listed = await store.list("registrations", 10);
  expect(listed.map((r) => [r.status, r.fields.status])).toEqual([
    ["pending", "waiting"],
    ["published", "waiting"],
  ]);
});

test("without such a field, status is the review, as before", async () => {
  const root = mkdtempSync(join(tmpdir(), "spaka-test-records-"));
  made.push(root);
  const store = new TestRecordStore(
    root,
    () => withFields("name"),
    () => {},
  );
  await store.add("guestbook", {
    id: "2026-12-08-1020-a1b2",
    submitted: "2026-12-08T15:20:00Z",
    status: "pending",
    fields: { name: "Ana" },
  });
  expect(readFileSync(join(root, ".spaka/test-records/guestbook/2026-12-08-1020-a1b2.md"), "utf8")).toContain(
    "status: pending",
  );
  expect((await store.list("guestbook", 10))[0]).toMatchObject({ status: "pending", fields: { name: "Ana" } });
});
