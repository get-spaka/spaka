import { afterEach, describe, expect, test, vi } from "vitest";
import {
  answerTasks,
  declaresSchedule,
  dueTasks,
  everyMinute,
  isDue,
  type PublishedTask,
  readSchedule,
  readTimezone,
  scheduleProblem,
  TASKS_PATH,
  timezoneProblem,
  triggerOf,
} from "./schedule.ts";

const at = (iso: string) => new Date(iso);
const due = (schedule: string, iso: string, timezone = "UTC") => isDue(readSchedule(schedule)!, at(iso), timezone);

describe("a task's schedule, cron's five fields (Q653)", () => {
  test("is read as minute, hour, day of the month, month and day of the week", () => {
    const daily = readSchedule("0 9 * * *")!;
    expect([...daily.minute]).toEqual([0]);
    expect([...daily.hour]).toEqual([9]);
    expect(daily.day.size).toBe(31);
    expect(daily).toMatchObject({ anyDay: true, anyWeekday: true });

    const office = readSchedule("*/15 8-18 * * mon-fri")!;
    expect([...office.minute]).toEqual([0, 15, 30, 45]);
    expect([...office.hour]).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect([...office.weekday]).toEqual([1, 2, 3, 4, 5]);

    const winter = readSchedule("0 0 1,15 Jan-MAR 7")!;
    expect([...winter.day]).toEqual([1, 15]);
    expect([...winter.month]).toEqual([1, 2, 3]);
    // 7 is Sunday, as 0 is.
    expect([...winter.weekday]).toEqual([0]);
    expect(winter).toMatchObject({ anyDay: false, anyWeekday: false });

    expect([...readSchedule("5/20 * * * *")!.minute]).toEqual([5, 25, 45]);
    expect([...readSchedule("  30   6 * * sun  ")!.weekday]).toEqual([0]);
  });

  test("anything else cannot be read, and the agent reads how to write it", () => {
    for (const text of [
      "0 9 * *",
      "0 9 * * * *",
      "60 * * * *",
      "* 24 * * *",
      "* * 0 * *",
      "* * * 13 *",
      "0 9 * * 8",
      "5-1 * * * *",
      "*/0 * * * *",
      "0 9 * * someday",
      "@daily",
      "every day at 9",
      "",
      42,
      undefined,
    ])
      expect(readSchedule(text), String(text)).toBeUndefined();
    expect(scheduleProblem("remind", "@daily")).toBe(
      'server/remind exports schedule = "@daily", which Spaka cannot read: write cron\'s five fields, minute hour day-of-month month day-of-week, such as "0 9 * * *" (each day at 9:00) or "*/15 8-18 * * mon-fri"',
    );
  });
});

describe("when a task is due, in its time zone (Q654)", () => {
  test("its hour is the zone's, summer time included", () => {
    // Paris is UTC+1 in winter, UTC+2 in summer.
    expect(due("0 9 * * *", "2026-01-15T08:00:00Z", "Europe/Paris")).toBe(true);
    expect(due("0 9 * * *", "2026-07-15T07:00:00Z", "Europe/Paris")).toBe(true);
    expect(due("0 9 * * *", "2026-07-15T08:00:00Z", "Europe/Paris")).toBe(false);
    // Half an hour away from UTC.
    expect(due("30 9 * * *", "2026-03-01T04:00:00Z", "Asia/Kolkata")).toBe(true);
    expect(due("30 9 * * *", "2026-03-01T04:30:00Z", "Asia/Kolkata")).toBe(false);
    // The day is the zone's too: Monday 0:30 in Auckland is still Sunday in UTC.
    expect(due("30 0 * * mon", "2026-03-01T11:30:00Z", "Pacific/Auckland")).toBe(true);
  });

  test("with both days given, either one is enough, as cron reads them", () => {
    // 2026-03-13 is a Friday the 13th; 03-06 a Friday; 04-13 a Monday; 03-10 a Tuesday.
    const either = "0 12 13 * fri";
    expect(due(either, "2026-03-13T12:00:00Z")).toBe(true);
    expect(due(either, "2026-03-06T12:00:00Z")).toBe(true);
    expect(due(either, "2026-04-13T12:00:00Z")).toBe(true);
    expect(due(either, "2026-03-10T12:00:00Z")).toBe(false);
    expect(due("0 12 * * fri", "2026-04-13T12:00:00Z")).toBe(false);
    expect(due("0 12 13 * *", "2026-03-06T12:00:00Z")).toBe(false);
  });

  test("the tasks due at a minute, by name", () => {
    const tasks: PublishedTask[] = [
      { name: "remind", schedule: "0 9 * * *", timezone: "Europe/Paris" },
      { name: "sweep", schedule: "*/5 * * * *", timezone: "UTC" },
      { name: "broken", schedule: "whenever", timezone: "UTC" },
    ];
    expect(dueTasks(tasks, at("2026-01-15T08:00:00Z"))).toEqual(["remind", "sweep"]);
    expect(dueTasks(tasks, at("2026-01-15T08:05:00Z"))).toEqual(["sweep"]);
    expect(dueTasks(tasks, at("2026-01-15T08:07:00Z"))).toEqual([]);
  });

  test("a time zone is one of the IANA database's", () => {
    expect(readTimezone("Europe/Paris")).toBe("Europe/Paris");
    expect(readTimezone(" UTC ")).toBe("UTC");
    expect(readTimezone("Mars/Olympus_Mons")).toBeUndefined();
    expect(readTimezone("")).toBeUndefined();
    expect(readTimezone(2)).toBeUndefined();
    expect(timezoneProblem("remind", "Paris")).toBe(
      'server/remind exports timezone = "Paris", which is not a time zone Spaka knows: write one of the IANA database\'s, such as "Europe/Paris" or "America/New_York"',
    );
  });
});

describe("Cloudflare's cron trigger, in UTC", () => {
  const task = (schedule: string, timezone: string): PublishedTask => ({ name: "t", schedule, timezone });

  test("wakes the Worker at each minute of the hour one of the tasks may be due, whatever the zone's offset", () => {
    expect(triggerOf([task("0 9 * * *", "Europe/Paris")], 2026)).toBe("0 * * * *");
    expect(triggerOf([task("0 9 * * *", "Asia/Kolkata")], 2026)).toBe("30 * * * *");
    expect(triggerOf([task("0 9 * * *", "Asia/Kathmandu")], 2026)).toBe("15 * * * *");
    expect(triggerOf([task("0 9 * * *", "Asia/Kolkata"), task("*/15 * * * *", "UTC")], 2026)).toBe(
      "0,15,30,45 * * * *",
    );
    expect(triggerOf([task("* * * * *", "UTC")], 2026)).toBe("* * * * *");
  });

  test("none without tasks it can read", () => {
    expect(triggerOf([], 2026)).toBeUndefined();
    expect(triggerOf([task("whenever", "UTC")], 2026)).toBeUndefined();
  });
});

describe("a module's text", () => {
  test("declares a schedule when it exports one, before it is run", () => {
    expect(declaresSchedule('export const schedule = "0 9 * * *";')).toBe(true);
    expect(declaresSchedule("const schedule = '0 9 * * *';\nexport { schedule, task };")).toBe(true);
    expect(declaresSchedule("export let schedule = x;")).toBe(true);
    expect(declaresSchedule("const schedule = '0 9 * * *';")).toBe(false);
    expect(declaresSchedule("export const scheduleLabel = 'Mornings';")).toBe(false);
  });
});

describe("every minute", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("ticks at the start of each minute, with that minute, until stopped", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-01-15T10:00:30Z"));
    const ticks: string[] = [];
    const stop = everyMinute((minute) => ticks.push(minute.toISOString()));
    vi.advanceTimersByTime(29_000);
    expect(ticks).toEqual([]);
    vi.advanceTimersByTime(1_000);
    expect(ticks).toEqual(["2026-01-15T10:01:00.000Z"]);
    vi.advanceTimersByTime(60_000);
    expect(ticks).toEqual(["2026-01-15T10:01:00.000Z", "2026-01-15T10:02:00.000Z"]);
    stop();
    vi.advanceTimersByTime(300_000);
    expect(ticks).toHaveLength(2);
  });

  test("a check's shorter minute ticks at the start of each of those (Q705)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-01-15T10:00:30.400Z"));
    const ticks: string[] = [];
    const stop = everyMinute((minute) => ticks.push(minute.toISOString()), undefined, 1_000);
    vi.advanceTimersByTime(600);
    expect(ticks).toEqual(["2026-01-15T10:00:31.000Z"]);
    vi.advanceTimersByTime(1_000);
    expect(ticks).toEqual(["2026-01-15T10:00:31.000Z", "2026-01-15T10:00:32.000Z"]);
    stop();
  });
});

describe(`POST ${TASKS_PATH} (Q655)`, () => {
  const tasks: PublishedTask[] = [
    { name: "remind", schedule: "0 9 * * *", timezone: "Europe/Paris" },
    { name: "sweep", schedule: "*/5 * * * *", timezone: "UTC" },
  ];
  const call = (o: { method?: string; key?: string; body?: string }) =>
    new Request(`https://surf.example${TASKS_PATH}`, {
      method: o.method ?? "POST",
      headers: o.key ? { authorization: `Bearer ${o.key}` } : {},
      ...(o.body !== undefined ? { body: o.body } : {}),
    });

  /** The endpoint over the tasks, counting those it ran; "sweep" fails. */
  const answer = async (request: Request, keys: (string | undefined)[] = ["tasks-key", undefined]) => {
    const ran: string[] = [];
    const response = await answerTasks(request, {
      tasks,
      keys,
      now: () => Date.parse("2026-01-15T08:00:00Z"),
      run: async (name) => {
        ran.push(name);
        if (name === "sweep") throw new Error("the API is down");
      },
    });
    return { status: response.status, body: await response.json(), ran };
  };

  test("runs the tasks due at a minute, now when none is given, or one by name", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await answer(call({ key: "tasks-key" }))).toEqual({
      status: 200,
      body: { ran: ["remind"], failed: [{ name: "sweep", message: "the API is down" }] },
      ran: ["remind", "sweep"],
    });
    expect(
      await answer(call({ key: "tasks-key", body: JSON.stringify({ at: "2026-01-15T08:05:00Z" }) })),
    ).toMatchObject({ status: 200, ran: ["sweep"] });
    expect(await answer(call({ key: "tasks-key", body: '{"at":"2026-01-15T08:07:00Z"}' }))).toEqual({
      status: 200,
      body: { ran: [], failed: [] },
      ran: [],
    });
    expect(await answer(call({ key: "tasks-key", body: '{"name":"remind"}' }))).toMatchObject({
      status: 200,
      body: { ran: ["remind"], failed: [] },
    });
    vi.restoreAllMocks();
  });

  test("only for a caller with one of the keys, by POST, with a body it can read", async () => {
    expect(await answer(call({ method: "GET", key: "tasks-key" }))).toMatchObject({ status: 405, ran: [] });
    expect(await answer(call({}))).toMatchObject({ status: 401, ran: [] });
    expect(await answer(call({ key: "tasks-kez" }))).toMatchObject({ status: 401, ran: [] });
    // A key the site was not given lets no one in.
    expect(await answer(call({ key: "undefined" }), [undefined, ""])).toMatchObject({ status: 401, ran: [] });
    expect(await answer(call({ key: "tasks-key", body: "{" }))).toMatchObject({ status: 400, ran: [] });
    expect(await answer(call({ key: "tasks-key", body: '{"at":"soon"}' }))).toMatchObject({ status: 400, ran: [] });
    expect(await answer(call({ key: "tasks-key", body: '{"name":"nope"}' }))).toMatchObject({
      status: 404,
      body: { error: "There is no task named nope." },
    });
  });
});
