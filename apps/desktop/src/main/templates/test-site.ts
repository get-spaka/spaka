// `@spaka/test`: what an app template's tests import (Q666). They run with
// Vitest, once in each place `pnpm template:test` starts (Spaka's preview,
// the Node export, the Cloudflare export under `wrangler dev`), and reach the
// site the way a visitor does, over HTTP. `site.clock(instant)` sets the time
// the site sees (Q690); `site.task(name)` runs a scheduled task now; `site.mails()` reads the e-mails Spaka's preview kept, in the
// preview alone (Q667): elsewhere no e-mail service is given, nothing leaves.
//
//   import { expect, test } from "vitest";
//   import { site } from "@spaka/test";
//
//   test("a booking is confirmed", async () => {
//     const sent = await site.as("anne").send("book", { slot: "sat-9", email: "anne@example.com" });
//     expect(sent.status).toBe(200);
//     expect(sent.text).toContain("Booked");
//   });
//
//   test.runIf(site.keepsMail)("and Anne gets an e-mail", async () => {
//     expect((await site.mails()).map((m) => m.to)).toContainEqual(["anne@example.com"]);
//   });
import { createHash } from "node:crypto";

export type Place = "preview" | "node" | "cloudflare";

/** What the site answered. */
export type Answer = { status: number; ok: boolean; text: string; headers: Headers };

/** An e-mail Spaka's preview kept instead of sending it (Q660). */
export type KeptMail = {
  from?: string;
  to: string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
  at: string;
};

export type Fields = Record<string, string | number | boolean | (string | number)[]>;

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: run these tests with pnpm template:test <the template's folder>.`);
  return value;
};

/** A visitor's address, made up from a name: the same name, the same visitor, whose limits are its own (Q633). */
function address(visitor: string): string {
  const [a = 0, b = 0, c = 0] = createHash("sha256").update(visitor).digest();
  return `10.${a}.${b}.${(c % 254) + 1}`;
}

class Site {
  constructor(private readonly visitor = "visitor") {}

  /** Where the tests run now. */
  get place(): Place {
    return env("SPAKA_TEST_PLACE") as Place;
  }

  /** Whether the e-mails sent are kept and can be read: in Spaka's preview alone (Q667). */
  get keepsMail(): boolean {
    return this.place === "preview";
  }

  /** The site's address for a path: "/", "/book?slot=sat-9". */
  url(path = "/"): string {
    return new URL(path, env("SPAKA_TEST_URL")).href;
  }

  /** The same site, reached by another visitor: the same name is the same visitor. */
  as(visitor: string): Site {
    return new Site(visitor);
  }

  /** A request as this visitor sends it. */
  async fetch(path: string, init: RequestInit = {}): Promise<Answer> {
    const headers = new Headers(init.headers);
    const from = address(this.visitor);
    // Who the visitor is, as the Node server and the preview read it from this machine, and as a Worker does.
    headers.set("x-forwarded-for", from);
    headers.set("cf-connecting-ip", from);
    const response = await fetch(this.url(path), { ...init, headers, redirect: "manual" });
    return { status: response.status, ok: response.ok, text: await response.text(), headers: response.headers };
  }

  /** A page, as the visitor opens it. */
  page(path = "/"): Promise<Answer> {
    return this.fetch(path);
  }

  /** A form sent to a server module's action, as a page's htmx sends it: the answer is its fragment. */
  send(module: string, fields: Fields = {}): Promise<Answer> {
    const body = new URLSearchParams();
    for (const [name, value] of Object.entries(fields))
      for (const one of Array.isArray(value) ? value : [value]) body.append(name, String(one));
    return this.fetch(`/_server/${module}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "hx-request": "true" },
      body,
    });
  }

  /**
   * Sets the site's clock (Q690): its server modules, its pages and its tasks see this instant, written with
   * its offset ("2026-12-11T18:20:00-05:00"), and time runs on from it, for the tests after too, until the
   * next call. While it is set, the scheduled tasks run only when a test asks (`site.task`). With no instant,
   * the real time again. Each place starts at the real time.
   */
  async clock(instant?: string | Date): Promise<void> {
    let at: number | null = null;
    if (instant !== undefined) {
      if (typeof instant === "string" && !/T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(instant))
        throw new Error(`site.clock("${instant}"): write an instant with its offset, as "2026-12-11T18:20:00-05:00".`);
      at = instant instanceof Date ? instant.getTime() : Date.parse(instant);
      if (!Number.isFinite(at)) throw new Error(`site.clock: "${String(instant)}" is not an instant.`);
    }
    await this.control("/clock", { method: "POST", body: JSON.stringify({ at }) });
  }

  /** Runs a module's scheduled task now, as its time would (Q637); throws what it threw. */
  async task(name: string): Promise<void> {
    const answer = (await this.control("/task", { method: "POST", body: JSON.stringify({ name }) })) as {
      error?: string;
    };
    if (answer.error) throw new Error(`server/${name}'s task failed: ${answer.error}`);
  }

  /** The e-mails the site sent since the tests began, oldest first: in Spaka's preview alone (Q667). */
  async mails(): Promise<KeptMail[]> {
    if (!this.keepsMail)
      throw new Error(
        `E-mails are read in Spaka's preview alone, not in the ${this.place} export: test.runIf(site.keepsMail).`,
      );
    return (await this.control("/mails")) as KeptMail[];
  }

  private async control(path: string, init: RequestInit = {}): Promise<unknown> {
    const response = await fetch(new URL(path, env("SPAKA_TEST_CONTROL")), {
      ...init,
      headers: { authorization: `Bearer ${env("SPAKA_TEST_KEY")}`, "content-type": "application/json" },
    });
    const json = (await response.json()) as unknown;
    if (!response.ok)
      throw new Error((json as { error?: string }).error ?? `template:test answered ${response.status}`);
    return json;
  }
}

/** The site under test, reached by a first visitor. */
export const site = new Site();
