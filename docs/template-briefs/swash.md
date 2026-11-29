# Swash: brief

Slice 9 of the packages and server modules plan: the template that shows the whole of it. A beginners' surf school (`business`) whose site reads today's sea. The opening says whether this morning suits a first lesson, from the real swell and wind (a `load` calling Open-Meteo, with a cache). Every lesson time shows the places it has left (SQL), a booking takes two fields (an `action`), and the timetable is a calendar (a `route` with the `ical-generator` package). Matt approved it on 2026-11-29, with Q562 on Open-Meteo's terms. It was shown to him at https://claude.ai/artifact/MUHrdx5TFmnRyBCvSGF8TZ.

## The name

`swash` is a working name: the thin sheet of water that runs up the beach after a wave has broken, where a beginner first stands up.

- A search found no template called Swash on Framer, ThemeForest or TemplateMonster.
- Lull, considered first, is sold on Framer, as a template for therapists.

## Concept

**Fogline Surf School**, at Linda Mar Beach in Pacifica, California. Linda Mar is a gentle beach, often in fog, and its water is cold. The school offers:

- group lessons for first-timers: 2 hours, suit and soft-top included, from $95;
- private lessons;
- Green Waves coaching for those who already stand;
- a summer camp for kids from 8 to 14.

The name is invented; the search found no school called it.

## Trends it draws on

Matt asked for at least eight current sites. Thirteen were read, nine looked at in a browser:

- surfing.academy
- paddlepaddlesurfproject.com
- escuelacantabradesurf.com
- desurfclub.com
- surfsimply.com
- koa-surf.com
- marshmellowsurf.com
- rapturecamps.com
- lapointcamps.com
- currumbinalleysurfschool.com.au
- glidesurfschool.co.uk
- letsgosurfing.com.au
- surfshacksagres.com

| Trend | Seen on | What Swash takes |
|---|---|---|
| A light page, one hot orange or red accent, a deep sea blue | surfing.academy, desurfclub.com, lapointcamps.com, marshmellowsurf.com | A cold fog white (not cream), a buoy orange, the Pacific's blue |
| Huge condensed or slanted capitals | paddlepaddlesurfproject.com, escuelacantabradesurf.com, rapturecamps.com, surfing.academy | Extra-condensed capitals in italic, for the call and the titles |
| Slogans as fragments, each ending with a period | lapointcamps.com, marshmellowsurf.com, surfsimply.com, koa-surf.com | The day's call itself: "Knee to waist-high. Clean. Good for a first wave." |
| A ladder of levels as cards with their skills | rapturecamps.com, lapointcamps.com, escuelacantabradesurf.com, currumbinalleysurfschool.com.au | Three steps that rise: Whitewater, Green waves, The lineup |
| "From" prices and light booking | desurfclub.com, currumbinalleysurfschool.com.au, marshmellowsurf.com, rapturecamps.com | "From" prices, and a real booking against the places left |
| Conditions with a verdict word; times that follow the tide | rapturecamps.com (Open-Meteo), glidesurfschool.co.uk | The verdict becomes the opening's headline; the model's tide beside the times |

None of the sites shows a real count of places. Only one shows swell figures, in a panel of its own. Swash puts both first, and today's sea moves its drawing.

## Direction and move

- **Direction**: salty, bright, sure of itself. It is a coach who tells you plainly whether it is the right morning.
- **Move**: the split screen. Only Covered has taken it so far. On one side, a lesson in the whitewater. On the other, a buoy-orange panel with:
  - the day's call;
  - four figures;
  - the next lesson with its places left;
  - the booking button.

  On a phone the photo goes above the panel, and the seam turns across.

## Type

One family, Sofia Sans, in two widths, under the OFL. Neither is in the inventory.

- **Headings**: Sofia Sans Extra Condensed, black, in capitals.
- **The call and the page titles**: the same, Black Italic, from `text-6xl` up to about `11vw` for the call.
- **Text**: Sofia Sans, 400 and 600, with tabular figures for the swell, the times and the places.

## Palette

| Role | Name | oklch | Use |
|---|---|---|---|
| Surface | Fog | 0.975 0.006 240 | Almost white, cold |
| Surface alt | Fog alt | 0.932 0.013 240 | Alternate sections |
| Text, neutral | Sea ink | 0.235 0.045 245 | Text, and text on orange |
| Primary | Buoy orange | 0.71 0.178 52 | The panel, the swell line, the page titles, slots with few places. h 52 had no primary |
| Secondary | Pacific | 0.42 0.11 240 | One band a page, and the footer. h 240 had no primary |
| Accent | Burnt buoy | 0.5 0.15 45 | Small marks on fog |

- Orange carries ink, never white.
- Shapes: soft corners, pill buttons, fine borders, no shadow.

## Motion

**Level: expressive.**

**Signature effect: the swell line (`swell.js`).**
- The opening's seam and the sections' top edges (`data-swell`) are one line.
- Its height follows today's wave height, and its waves pass at the real period. Every seventh wave a set comes a little higher.
- No other template moves its drawing with live data.

**Around it:**
- The ladder's steps climb once, one after another (Motion).
- The places count down as more people are added to a booking.
- No Lenis.

**Under reduced motion, in edit mode, or with no conditions**, the line is still, at the shape the page was written with, and every page is whole.

## Server

Four modules in `server/`, with no secret:

- **`conditions.ts`**, a `load` kept 30 minutes.
  - It reads Open-Meteo's marine and forecast APIs for the beach of the `spot` record: its position, the way it faces, its units and its biggest waves for a first lesson.
  - It gives the call, the figures, the wind as offshore or onshore, the model's tide, the day by three hours and three days ahead.
  - With no answer it gives nothing, and the pages say the school's own sentence.
- **`schedule.ts`**, a `load`. It lays the week of `sessions` over 14 days, less the places taken, counted in SQL.
- **`book.ts`**, an `action`.
  - It takes the places in one `UPDATE … WHERE taken + ? <= places`, so that two people booking at once never overbook.
  - It adds the booking to the collected datasource `bookings`, which the school reads in the Content tab, and gives the places back if the booking is refused.
  - Its answer is `fragments/booked.liquid`, with the lesson's `.ics`.
- **`calendar.ts`**, a `route` with `ical-generator`.
  - `/_server/calendar` gives the next eight weeks, to subscribe to.
  - `/_server/calendar/<day>_<session>.ics` gives one booked lesson, at the beach's own time.

**Q562.** Open-Meteo's free API is for non-commercial use. The guide says a published business site takes its subscription. The optional secret `OPEN_METEO_KEY` switches the calls to Open-Meteo's commercial addresses, and the credit "Sea and weather data by Open-Meteo.com" (CC BY 4.0) stays beside its data.

**The checks.** `template:check` renders a template's pages with every `load` answering nothing, as when the service does not answer. It checks `server/`'s imports, files and kinds, and asks for `"app": "0.2.0"`.

## Pages

| Page | Sections |
|---|---|
| Home `/` | The split opening; the sea this morning with the tide; the ladder; the next lessons with places; the first morning hour by hour; what every lesson brings; students' words; questions |
| Lessons `/lessons`, a page per lesson | The ladder, then four lessons as cards: First Waves, Green Waves, Private, Groms camp. A lesson's page gives what you learn, its length, group, ages and price from, its story, and its next times |
| Book `/book` | 14 days of lessons with their places; the form; subscribing to the timetable; the policies |
| Conditions `/conditions` | The call as the title; the day by three hours; three days ahead; the tide; how the school decides, with the wetsuit for the water |
| The school `/school` | The coaches; how the school decides; the beach and how to get there; students' words |

- **Datasources**: `navigation`, `spot` (one record), `lessons`, `sessions`, `bookings` (collected), `coaches`, `voices`, `faq`, `included`, `morning` and `levels`.
- **Its blocks**:
  - the split opening (`hero-swash-split`);
  - today's sea (`features-swash-today`);
  - the ladder (`steps-swash-ladder`);
  - the next lessons (`events-swash-next`).

## What varies

**Home (`/`), with the choices for the whole site**

- How do people book a lesson?
  1. Online, with the places left (as built). This needs a server.
  2. A request the school confirms: a collected form that works when the site is static.
  3. A booking service or a message: a link that leaves the site.
- Where do the conditions come from?
  1. Live, from Open-Meteo (as built).
  2. The school's morning call, written by hand. Without it, the Conditions page goes.

**Lessons (`/lessons`)**

- Are prices on the site?
  1. "From" prices (as built).
  2. On request.

**Book (`/book`)**

- Do people pay when they book?
  1. On the beach (as built).
  2. A deposit online. It needs a payment service and its secret key, so it is proposed as a change of its own, not built.

**The school (`/school`)**

- Who appears on the page?
  1. The coaches, by name, with their photo (as built).
  2. The school without faces.

## Images

Free photos from Wikimedia Commons and Openverse:

- a lesson in the whitewater;
- a class practicing the pop-up;
- boards on a grey beach;
- green waves;
- a coach riding with a student;
- kids balancing on boards;
- the fog over Pacifica State Beach;
- three photos for the coaches, without close portraits.

No generated image.
