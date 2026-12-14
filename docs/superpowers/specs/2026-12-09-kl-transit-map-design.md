# KL Transit Map — Design

Date: 2026-12-09 · Status: draft for approval

## Intent
A portfolio piece that is also a real product for people in the Klang Valley: a beautiful, schematic map of
the Rapid KL rail network. You plan a trip between any two stations and watch the route draw itself, while
trains move along every line, simulated from the official timetables. The focus is product design and
motion in the browser, built on real open data.

## Decided by the user
- Project #1 from the idea list. Stack: Next.js, TypeScript, Tailwind CSS, GSAP. Delivered as a zip.
- **Schematic map** (not geographic), **hand-tuned layout** (my pick, handed over).

## The data (Prasarana GTFS, via data.gov.my; the user supplied the current zip)
- **8 lines, 187 stops**, with official colours:
  - Ampang (AG, orange)
  - Sri Petaling (PH, maroon)
  - Kelana Jaya (KJ, red)
  - Kajang (KGL, green)
  - Putrajaya (PYL, yellow)
  - KL Monorail (MR, lime)
  - Shah Alam (SA, magenta)
  - Sunway BRT (BRT, dark green)
- **Timetables are by frequency:** each line has stop-to-stop times plus headways per time band, for Mon–Fri,
  Sat and Sun.
- **Interchanges:** 20 stations share a name across lines (Masjid Jamek, Titiwangsa, Chan Sow Lin, Pasar Seni,
  Bukit Bintang, TRX, …). On top of those I'll add the known **walking links** that have different names:
  - KL Sentral ↔ KL Sentral (Monorail)
  - KL Sentral ↔ Muzium Negara
  - Bukit Nanas ↔ Dang Wangi
  - Merdeka ↔ Plaza Rakyat
  - Persiaran KLCC ↔ KLCC
- **No live positions exist for rail**, so the trains on the map are simulated, and the page says so.
- **The feed's calendar ends 31 Dec 2026.** I'll treat the weekday pattern as ongoing (ignore the end date),
  and the build also fetches a fresh copy from api.data.gov.my on every deploy. The bundled zip is the
  fallback if that download fails, so the site never goes dark.

## What you see and do
- **The map:**
  - The full network as a clean schematic: 45° angles, even station spacing, line colours, interchange pills.
  - Pan and zoom (mouse, trackpad, pinch). Station labels fade in as you zoom.
  - Desktop shows a side panel; phones get a bottom sheet.
- **Trip planner:**
  - Pick From and To by typing (search) or by tapping stations on the map. A swap button flips them.
  - The departure time is now, or a chosen time and day.
  - The result shows the fastest route:
    - each leg with its line colour, the direction to take ("towards Gombak") and the number of stops
    - where to change and the walk between platforms
    - the expected wait, the total journey time and the arrival time
  - The route **draws itself** along the lines with GSAP, the rest of the network dims, and a dot travels
    the route.
  - The URL updates (`?from=…&to=…`) so a trip can be shared.
- **Trains:**
  - Every line shows trains moving between stations at the right spacing for the time and day (peak versus
    off-peak), pausing at stations, in KL time.
  - At night, outside service hours (roughly 23:30–06:00), the trains stop and the map says the line is
    closed.
- **Station card:** tap a station to see its lines, the next trains in each direction, its interchanges and
  whether it is step-free (all stations are marked accessible in the data).
- **Line view:** pick a line to isolate it, with its stations in order and its service frequency now.

## Look and feel
- Light and editorial, like a well-designed printed transit map (off-white paper, crisp coloured lines,
  dark ink type), with a dark mode.
- **Motion:**
  - A short intro where the lines draw in one by one.
  - Smooth route reveals and gentle camera moves to fit a trip.
  - Respects reduced motion.

## Goals
- Correct routes and times for typical trips, for example KL Sentral → KLCC on the Kelana Jaya line, or
  TRX → Titiwangsa with a change on the Putrajaya line.
- Fast and smooth on phones: one SVG map, and trains drawn without layout thrash.
- Accessible: keyboard station search, readable contrast, labels that screen readers can use.

## Non-goals
- KTM Komuter, ERL and buses (different feeds; maybe later).
- Fares (not in the data). Real-time positions (they don't exist for rail).
- A geographic street map.

## Anti-goals
- A route planner that gives wrong advice, such as an impossible transfer or a wrong direction. A small
  route is better than a wrong one.
- Moving trains that pretend to be live.
- An unreadable centre of KL. The dense interchanges must stay legible; that's why the layout is hand-tuned.

## How it's built (my calls)
- **Build-time data step** (Node script): download the GTFS zip, parse it, and write compact JSON:
  - lines (with colours and ordered stations)
  - station-to-station run times
  - headway bands per service day
  - interchanges and walking links
- **Layout file:** a hand-made JSON of schematic positions for all 187 stops. It starts from the real
  coordinates, then I straighten it. Tests check that every segment is 0/45/90° and that interchanges line
  up.
- **Routing:** Dijkstra over station-to-station edges.
  - Cost = run time + expected wait (half the current headway when boarding or changing lines) + transfer
    walk time.
  - Pure TypeScript, unit-tested with known journeys.
- **Simulation:** for each line, direction and moment, the train positions come from the departures implied
  by the headway bands and the run times. Pure functions, tested.
- **Rendering:** the SVG map with GSAP for the reveals. The trains are drawn in a canvas layer over the SVG.
- Vitest for the logic; no new services; deployed on Vercel.

## Left to the builder
Exact schematic coordinates, label placement, walking times per transfer (default 4 minutes, longer for KL
Sentral ↔ Monorail), colours for dark mode, and animation timings.
