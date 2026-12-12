---
name: server-modules
description: How to give a Spaka site code that runs on its server — server/<name>.ts modules exporting load (data a page asks for with {% load %}), action (a form posted to /_server/<name>), route (another service's call, such as a payment confirmation) and task (something done on its own at set times, such as a reminder sent each morning), with the site's records, SQL on its database with migrations and seeds of examples, a cache, a folder for files, and the packages they import. Use before writing any server module, when a page needs data from another service, a form must do more than keep what was sent, or the maker asks for a booking, a payment, an e-mail, a reminder or a calendar.
---

# Server modules

A server module is a file of the site's own code in `server/`, in TypeScript or JavaScript, that Spaka runs on the site's server: in the preview, in a process of its own, and once published, on the Node server or the Cloudflare Worker. The pages stay in Liquid: a module gives them data or answers a form, and never writes a page's HTML, so the maker keeps editing every element.

Reach for one only when templates and datasources cannot do it:

- a page shows another service's data (the weather, a feed, opening hours from an API);
- a form does more than keep what was sent: it checks places left, books, pays, sends a message;
- another service calls the site (a payment confirmation, a webhook), or the site serves a file that is not a page (a calendar in `.ics`);
- something must happen on its own at set times: a reminder each morning, a weekly summary, old bookings cleared at night.

A form that only keeps what visitors send stays a collected datasource posting to `/_data/<name>` (the datasources skill), with no module.

## A module

`server/weather.ts` is the module `weather`. It exports any of four functions, and settings:

```ts
// server/weather.ts
export const cache = "30m"; // a load's results kept 30 minutes, by arguments; without it, never kept

export async function load(args: { city: string }, { env, data, sql, files }) {
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ … })}`);
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
  const forecast = await response.json();
  return { city: args.city, temperature: forecast.current.temperature_2m };
}
```

- **`load(args, context)`** gives data to a page or a fragment. It returns plain data (objects, lists, text, numbers; a date becomes its ISO text).
- **`action(fields, context)`** answers a form htmx posts to `/_server/<name>`, with the fields sent (a field sent twice is a list). It returns `{ problems: ["…"] }` when something is wrong, shown in the form like a datasource's problems, or its result, shown with the fragment named by `answer`.
- **`task(context)`** does something on its own at the times its `schedule` gives (below); no visitor and no page ask for it.
- **`route(request, context)`** answers any other request to `/_server/<name>` or `/_server/<name>/…`: it gets the standard `Request` and returns a `Response`. A route gets no trap field and no limit per visitor: check what calls it (a signature, a secret in the address).
- **`export const answer = "booked"`**: the fragment `fragments/booked.liquid` shows an action's result, as `answer`. Without it, a text result is shown as the message, anything else as "Thank you, it was sent."
- **`export const cache = "10m"`** (`30s`, `10m`, `2h`, `1d`): only for a `load` whose answer may be a little old.
- **`export const limit = "30/10m"`**: how many times one visitor may send the action, in minutes (`m`) or hours (`h`), at most 1000 sends in 24 hours. Without it, five sends in ten minutes, right for a form filled in once; a vote or a sign-up clicked several times on one visit needs more (`"30/10m"`). Spaka counts the same way in the preview, where you count as a visitor, and once published. A limit Spaka cannot read is an error that reaches you with the page's errors, and the form answers that something went wrong.

The context:

- `env`: the site's secrets, by name (below), and nothing else of the machine's environment.
- `data`: the site's records. `await data.list("lessons")` gives a datasource's records as templates see them; `await data.add("bookings", { email, lesson })` adds one to a collected datasource, checked against its definition as a form is, and answers `{ id }` or `{ problems }`; a module may give its maker's fields (`private: true`, the datasources skill) where a form may not. `await data.set("bookings", id, { status: "cancelled" })` changes fields of a record, maker's fields or what the visitor wrote, checked as a form's are: a null clears one, a required one cannot be cleared, and it throws, saying why, when the record or the field does not exist.
- `sql`: SQL on the site's own database (SQLite; D1 on Cloudflare). `await sql.all(query, ...params)`, `await sql.get(…)` (a row, or undefined), `await sql.run(…)` (`{ changes }`). Always pass values as `?` parameters, never inside the query's text.
- `files`: a folder the module may write in, outside the project, kept between restarts. Cloudflare has none: write files only when the site will be published on Node.
- `request`: for an action, the request that sent the form.

## Secrets

A key a module needs (a payment service's secret key, an e-mail service's key) is a secret: Spaka keeps it encrypted on the maker's computer, never in the project, and gives it to the modules alone, as `env.PAYMENT_KEY`.

- Ask for it with ask_secret, once, when you write the module that reads it: its name in capitals (`PAYMENT_KEY`), what it is for, and where the maker finds it, in their language. The maker types it in a card; you learn only whether it was given, never its value.
- Never write a key in a file, a page or the conversation, and never ask the maker to paste one in a message.
- Reading a secret that is not given throws an error that says so, which reaches you with the page's errors: write the page so that it still reads well without it.
- Publish writes the secrets into the exported folder's `.env`, which the Node server reads and Cloudflare's deploy gives to the Worker.

## In a page

```liquid
{% load weather city: "Biarritz" %}
<p>{{ weather.city }}: {{ weather.temperature }}°</p>
```

The tag runs the module's `load` with its arguments (values or Liquid variables, `params.city`) and puts its result under the module's name, for the rest of the page. A `load` that fails leaves it empty and the page still shows: write the page so that an empty result reads well (`{% if weather %}…{% endif %}`).

What `load` and an action return is printed as it is. Text that came from a visitor (a form's field, a row your module keeps in SQL from one, `params`) goes through `| escape` wherever it is printed, attributes included: `{{ answer.name | escape }}`, `value="{{ search.q | escape }}"`. A visitor's address goes in an `href` only when the module checked it starts with `https://`. Records from `data.list` come as templates see them: print them as they are, never escaped again.

A form posts to the action like this, its problems and answer swapped in place as with a datasource's form:

```liquid
<form hx-post="/_server/book" hx-target="this" hx-swap="outerHTML" hx-status:422="target:#book-problems">
  <div id="book-problems"></div>
  …
</form>
```

Spaka adds the hidden trap field against robots, and limits each visitor to five sends in ten minutes, or the module's own `limit`; never write either yourself.

## Scheduled tasks

A module that exports `task` and `schedule` is run at each minute its schedule gives, with a load's context (`env`, `data`, `sql`, `files`):

```ts
// server/remind.ts
export const schedule = "0 9 * * *"; // each day at 9:00

export async function task({ sql, env }) {
  const due = await sql.all("SELECT name, email FROM bookings WHERE day = date('now', '+1 day')");
  for (const booking of due) await sendReminder(booking, env.MAILER_KEY);
  return { sent: due.length };
}
```

- **`schedule`** is cron's five fields: minute, hour, day of the month, month, day of the week. `*` is any; `8-18` a range; `1,15` a list; `*/15` every fifteen; months and days by number or by their first three letters (`mon-fri`, `jan`); Sunday is 0 or 7. `"0 9 * * *"` each day at 9:00, `"*/15 8-18 * * mon-fri"` every quarter hour on working days, `"0 3 1 * *"` the 1st of each month at 3:00. A schedule Spaka cannot read is an error that reaches you with the page's errors.
- **`export const timezone = "Europe/Paris"`**, a zone of the IANA database, only when the task must run at another place's time. Without it, a task runs at the website's time: the maker's computer's zone, written into the published site.
- A task finishes once its work is done: keep it short (a few seconds), and give it no work a visitor waits for.

In the preview, the tasks run at their time while the website is open in Spaka; what they print and their errors reach you with the page's errors. To try one now instead of waiting, call run_task with the module's name: it runs on the preview's database and calls the services it calls for real, so try it with test data. Once published, the Node server and Cloudflare run them at their time, Spaka's hosting too; a static site cannot, and its export refuses a website with tasks.

## The database

A module's tables come from migrations, SQL files in `server/migrations/`, applied once each, in the order of their names: `0001-places.sql`, `0002-waiting-list.sql`. Spaka applies them in the preview and once published. Never change a migration once written: add the next one. A migration that fails is not applied, and its error reaches you with the page's errors.

```sql
-- server/migrations/0001-places.sql
CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL);
INSERT INTO places VALUES ('morning', 8), ('evening', 6);
```

What the published site needs from its first day (the lessons and their places) goes in a migration. Examples that make the app open in working order in the preview (a few bookings, a waiting list) go in seeds, SQL files in `server/seeds/`, played in the order of their names after the migrations, only when the preview's database is made or reset, and never published:

```sql
-- server/seeds/0001-bookings.sql
INSERT INTO bookings (name, lesson, day) VALUES ('Ana Lopez', 'morning', date('now', '+2 days'));
```

Seeds are played only on a new database: after writing or changing one, or a migration the database already passed, call reset_database, which empties the preview's database and plays the migrations then the seeds again (the maker can do the same in the website's settings). A seed that fails is not played, nor the ones after it, and its error reaches you with the page's errors. When you adapt a template for the maker, replace its seeds' examples with ones from the maker's trade (their lessons, their clients' kind of names, their prices), then call reset_database.

The database also holds `records`, where a published site keeps what visitors send through collected datasources. Use `data` for those records, never SQL on `records`: in the preview they are test records, which SQL does not see.

## TypeScript

Spaka runs TypeScript as it is, with no build step and no `tsconfig.json`, so:

- import a type with `import type { Booking } from "./types.ts"`, never with a plain `import`;
- write each relative import with its extension: `./types.ts`, `./shared.js`;
- `enum` and constructor properties work; decorators and JSX do not.

## Packages

A module imports a package by its name, added first with add_package (`import { generateIcs } from "ical-generator"`), and Node's own modules with `node:` (`node:crypto`). The server's packages never reach visitors' browsers.

## What a module may not do

It reads the project and writes only in its `files` folder: it cannot start a program, read the maker's other files or write in the project. The network is open: call only the services the site needs, and send them nothing a visitor did not agree to.

## Cookies

The websites published with Spaka share one domain, `spaka.page`. A cookie that matters (a visitor's session, a sign-in, a cart) stays its website's own when its name starts with `__Host-` and it is set with `Secure` and `Path=/`, its host alone, with no `Domain`:

```ts
headers.append("set-cookie", `__Host-session=${id}; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`);
```

No other website can then set or replace it. The preview, on `localhost`, keeps such a cookie as a published website does.

## Once published

Publish bundles `server/` with the packages it imports, for the way the maker picks:

- **Node server**: everything runs as in the preview; `files` is kept beside the site's database.
- **Cloudflare**: the same on D1, but with no `files` folder, which the export says.
- **Static site**: each `load` runs once, at export, and its answer stays in the page as it was then; an `action` or a `route` has no server to run on, which the export says, and a website with a `task` cannot be exported as a static site at all. Prefer a server when a page shows changing data, a form books, pays or sends, or something runs at set times.

## Checking

Spaka starts the modules again whenever a file of `server/` or `package.json` changes. A module's errors, a failed migration or seed and what it prints with `console.log` reach you with the page's errors: look at the page (look_at_preview) after writing a module, try its form there, and fix what it says.
