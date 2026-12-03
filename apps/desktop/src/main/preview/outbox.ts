// The e-mails a website's server modules sent in the preview (Q660): none
// leaves; Spaka keeps each one, newest first, in the project's data
// (outbox.json), and the Content tab shows them, one opened in the page's
// place as it would be read.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { OutboxMail } from "@spaka/runtime/node";
import type { KeptMail } from "../../shared/ipc";

/** The e-mails kept for a website, the oldest let go. */
const MOST_KEPT = 100;

export class Outbox {
  constructor(private readonly dataFor: (projectId: string) => string) {}

  list(projectId: string): KeptMail[] {
    try {
      const raw = JSON.parse(readFileSync(this.file(projectId), "utf8"));
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  keep(projectId: string, mail: OutboxMail, at = new Date()): KeptMail {
    const kept: KeptMail = {
      ...mail,
      id: `${at.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      at: at.toISOString(),
    };
    writeFileSync(this.file(projectId), JSON.stringify([kept, ...this.list(projectId)].slice(0, MOST_KEPT)));
    return kept;
  }

  clear(projectId: string) {
    writeFileSync(this.file(projectId), "[]");
  }

  private file(projectId: string) {
    return join(this.dataFor(projectId), "outbox.json");
  }
}
