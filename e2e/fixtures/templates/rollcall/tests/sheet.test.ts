import { site } from "@spaka/test";
import { describe, expect, test } from "vitest";

// One after the other, on the same database: its seeds give the sheet three places (Q668).
describe("the sign-up sheet", () => {
  test("starts with its three places", async () => {
    const page = await site.page("/");
    expect(page.status).toBe(200);
    expect(page.text).toContain("3 places left");
  });

  test("a sign-up takes a place", async () => {
    const sent = await site.as("anne").send("join", { name: "Anne", email: "anne@example.com" });
    expect(sent.status).toBe(200);
    expect(sent.text).toContain("You are in, Anne.");
    expect((await site.page("/")).text).toContain("2 places left");
  });

  test("three people at once for the last two places: two get one", async () => {
    const answers = await Promise.all(
      ["Ben", "Chloe", "Dan"].map((name) =>
        site.as(name).send("join", { name, email: `${name.toLowerCase()}@example.com` }),
      ),
    );
    expect(answers.map((a) => a.status).sort()).toEqual([200, 200, 422]);
    expect(answers.find((a) => a.status === 422)?.text).toContain("The sheet is full.");
    expect((await site.page("/")).text).toContain("0 places left");
  });

  test("a visitor who sends too often is stopped, and the next one is not", async () => {
    const eve = site.as("eve");
    const statuses = [];
    for (let i = 0; i < 3; i++)
      statuses.push((await eve.send("join", { name: "Eve", email: "eve@example.com" })).status);
    expect(statuses).toEqual([422, 422, 429]);
    expect((await site.as("fay").send("join", { name: "Fay", email: "fay@example.com" })).status).toBe(422);
  });

  test.runIf(site.keepsMail)("each one in gets an e-mail, kept by Spaka's preview", async () => {
    const mails = await site.mails();
    expect(mails).toHaveLength(3);
    expect(mails[0]).toMatchObject({ to: ["anne@example.com"], subject: "You are on the list" });
  });

  test("the reminder reminds each one once", async () => {
    await site.task("remind");
    await site.task("remind");
    if (site.keepsMail) expect((await site.mails()).filter((m) => m.subject === "Tomorrow")).toHaveLength(3);
  });

  test("the clock a test sets is the site's, until it gives the real time back (Q690)", async () => {
    await site.clock("2031-07-04T23:30:00-05:00");
    expect((await site.page("/")).text).toContain("Today is 2031-07-05.");
    await site.clock();
    expect((await site.page("/")).text).toContain(`Today is ${new Date().toISOString().slice(0, 10)}.`);
  });
});
