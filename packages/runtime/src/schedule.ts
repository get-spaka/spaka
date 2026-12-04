// A server module's scheduled task (Q637, Q653, Q654): a module that exports
//   task(context)              what it does, with a load's context (env, data, sql);
//   schedule = "0 9 * * *"     when: cron's five fields, minute hour
//                              day-of-month month day-of-week;
//   timezone = "Europe/Paris"  in which zone, when not the site's (the
//                              computer's, written into site.json at export).
// The preview's process and the Node server run them at each minute they are
// due; a Cloudflare Worker is woken by its cron trigger; on Spaka's hosting,
// the dispatch Worker calls each site's POST /_spaka/tasks (Q655). Portable:
// no Node-only API.

/** A schedule read: the values each field allows. */
export type Schedule = {
  minute: Set<number>;
  hour: Set<number>;
  day: Set<number>;
  month: Set<number>;
  weekday: Set<number>;
  /** Day-of-month or day-of-week given as `*`: then the other alone decides, as cron does. */
  anyDay: boolean;
  anyWeekday: boolean;
};

/** A task as a published site knows it (site.json): its module, its schedule and its zone. */
export type PublishedTask = { name: string; schedule: string; timezone: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const FIELDS: { min: number; max: number; names?: string[] }[] = [
  { min: 0, max: 59 },
  { min: 0, max: 23 },
  { min: 1, max: 31 },
  { min: 1, max: 12, names: MONTHS },
  { min: 0, max: 7, names: WEEKDAYS },
];

function field(text: string, { min, max, names }: (typeof FIELDS)[number]): Set<number> | undefined {
  const values = new Set<number>();
  const value = (t: string | undefined) => {
    if (t === undefined) return undefined;
    if (/^\d+$/.test(t)) return Number(t);
    const i = names?.indexOf(t.toLowerCase()) ?? -1;
    return i >= 0 ? i + min : undefined;
  };
  for (const part of text.split(",")) {
    const m = /^(?:\*|([a-z0-9]+)(?:-([a-z0-9]+))?)(?:\/(\d+))?$/i.exec(part);
    if (!m) return undefined;
    let from: number | undefined = min;
    let to: number | undefined = max;
    if (m[1] !== undefined) {
      from = value(m[1]);
      // n/step goes from n to the end, as cron reads it.
      to = m[2] !== undefined ? value(m[2]) : m[3] !== undefined ? max : from;
    }
    const step = m[3] !== undefined ? Number(m[3]) : 1;
    if (from === undefined || to === undefined || from < min || to > max || from > to || step < 1) return undefined;
    for (let v = from; v <= to; v += step) values.add(v);
  }
  return values;
}

/** A schedule as a module writes it, cron's five fields (Q653); undefined when it cannot be read. */
export function readSchedule(text: unknown): Schedule | undefined {
  if (typeof text !== "string") return undefined;
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 5) return undefined;
  const sets = parts.map((part, i) => field(part, FIELDS[i]!));
  if (sets.some((s) => !s)) return undefined;
  const [minute, hour, day, month, weekday] = sets as Set<number>[];
  // 7 is Sunday too.
  if (weekday!.delete(7)) weekday!.add(0);
  return {
    minute: minute!,
    hour: hour!,
    day: day!,
    month: month!,
    weekday: weekday!,
    anyDay: parts[2]!.startsWith("*"),
    anyWeekday: parts[4]!.startsWith("*"),
  };
}

/** What the agent reads when a module's schedule cannot be read. */
export function scheduleProblem(name: string, text: unknown): string {
  return `server/${name} exports schedule = ${JSON.stringify(text) ?? String(text)}, which Spaka cannot read: write cron's five fields, minute hour day-of-month month day-of-week, such as "0 9 * * *" (each day at 9:00) or "*/15 8-18 * * mon-fri"`;
}

/** A time zone of the IANA database, as Intl names it; undefined when unknown. */
export function readTimezone(text: unknown): string | undefined {
  if (typeof text !== "string" || !text.trim()) return undefined;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: text.trim() }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** What the agent reads when a module's time zone is unknown. */
export function timezoneProblem(name: string, text: unknown): string {
  return `server/${name} exports timezone = ${JSON.stringify(text) ?? String(text)}, which is not a time zone Spaka knows: write one of the IANA database's, such as "Europe/Paris" or "America/New_York"`;
}

/** This computer's time zone, the site's when a module says none (Q654). */
export function systemTimezone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

const formats = new Map<string, Intl.DateTimeFormat>();

/** A moment's minute, hour, day, month and weekday in a time zone. */
export function localTime(at: Date, timezone: string) {
  let format = formats.get(timezone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      weekday: "short",
    });
    formats.set(timezone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(at).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    weekday: WEEKDAYS.indexOf(String(parts.weekday).toLowerCase().slice(0, 3)),
  };
}

/** Whether a schedule falls at a moment's minute, in a time zone. */
export function isDue(schedule: Schedule, at: Date, timezone: string): boolean {
  const t = localTime(at, timezone);
  if (!schedule.minute.has(t.minute) || !schedule.hour.has(t.hour) || !schedule.month.has(t.month)) return false;
  const day = schedule.day.has(t.day);
  const weekday = schedule.weekday.has(t.weekday);
  if (schedule.anyDay && schedule.anyWeekday) return true;
  if (schedule.anyDay) return weekday;
  if (schedule.anyWeekday) return day;
  // Both given: either one, as cron reads them.
  return day || weekday;
}

/** The tasks due at a moment's minute, by name. */
export function dueTasks(tasks: PublishedTask[], at: Date): string[] {
  return tasks
    .filter((task) => {
      const schedule = readSchedule(task.schedule);
      return !!schedule && isDue(schedule, at, task.timezone);
    })
    .map((task) => task.name);
}

/** A time zone's offsets from UTC over a year, in minutes: its winter's and its summer's. */
function offsetsOf(timezone: string, year: number): Set<number> {
  const offsets = new Set<number>();
  for (let month = 0; month < 12; month++)
    for (const day of [1, 15]) {
      const at = Date.UTC(year, month, day, 12);
      const t = localTime(new Date(at), timezone);
      offsets.add((Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute) - at) / 60_000);
    }
  return offsets;
}

/**
 * The cron trigger, in UTC, that wakes a Worker at every minute one of the
 * tasks may be due: each hour, at the minutes their schedules give, moved by
 * their zones' offsets. Cloudflare's triggers run in UTC; the Worker then
 * runs only the tasks due in their own zone. Undefined without tasks.
 */
export function triggerOf(tasks: PublishedTask[], year = new Date().getUTCFullYear()): string | undefined {
  const minutes = new Set<number>();
  for (const task of tasks) {
    const schedule = readSchedule(task.schedule);
    if (!schedule) continue;
    for (const offset of offsetsOf(task.timezone, year))
      for (const minute of schedule.minute) minutes.add((((minute - offset) % 60) + 60) % 60);
  }
  if (!minutes.size) return undefined;
  return `${minutes.size === 60 ? "*" : [...minutes].sort((a, b) => a - b).join(",")} * * * *`;
}

/** Whether a module's text declares a schedule, before it is run: the preview then keeps its process running. */
export function declaresSchedule(code: string): boolean {
  return /\bexport\s+(?:const|let|var)\s+schedule\b|\bexport\s*\{[^}]*\bschedule\b/.test(code);
}

/**
 * Calls tick at the start of each minute, with that minute, until stopped:
 * the preview's process and the Node server run the tasks due then. A check
 * of the preview gives a shorter minute (Q705): it then ticks at the start of
 * each of those, with that instant.
 */
export function everyMinute(tick: (at: Date) => void, now = () => Date.now(), minute = 60_000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const next = () => {
    const t = now();
    const at = Math.floor(t / minute) * minute + minute;
    timer = setTimeout(() => {
      if (stopped) return;
      tick(new Date(at));
      next();
    }, at - t);
    // Never what alone keeps a process running.
    (timer as { unref?: () => void }).unref?.();
  };
  next();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

/** The path of a published site's tasks (Q655), for its tasks key or its management token. */
export const TASKS_PATH = "/_spaka/tasks";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The same text, compared in a time that does not tell where they differ. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * POST /_spaka/tasks (Q655): runs the tasks due at a minute (`{ "at": ISO
 * time }`, now when none), or one by name (`{ "name": "remind" }`), for a
 * caller with one of the keys: Spaka's hosting's tasks key, the management
 * token. Answers with those that ran and those that failed.
 */
export async function answerTasks(
  request: Request,
  o: {
    tasks: PublishedTask[];
    run: (name: string) => Promise<unknown>;
    keys: (string | undefined)[];
    now?: () => number;
  },
): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "Send the tasks a POST." });
  const given = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!given || !o.keys.some((key) => key && same(key, given)))
    return json(401, { error: "This needs the site's tasks key or its management token." });
  let body: { at?: unknown; name?: unknown } = {};
  const text = await request.text();
  if (text.trim())
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      return json(400, { error: "The body is not JSON." });
    }
  let names: string[];
  if (body.name !== undefined) {
    if (!o.tasks.some((t) => t.name === body.name)) return json(404, { error: `There is no task named ${body.name}.` });
    names = [String(body.name)];
  } else {
    const at = body.at === undefined ? (o.now ?? Date.now)() : Date.parse(String(body.at));
    if (Number.isNaN(at)) return json(400, { error: "at is not a time." });
    names = dueTasks(o.tasks, new Date(at));
  }
  const ran: string[] = [];
  const failed: { name: string; message: string }[] = [];
  await Promise.all(
    names.map(async (name) => {
      try {
        await o.run(name);
        ran.push(name);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`server/${name} (task): ${message}`);
        failed.push({ name, message });
      }
    }),
  );
  return json(200, { ran: ran.sort(), failed });
}
