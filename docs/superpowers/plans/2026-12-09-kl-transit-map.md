# KL Transit Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A schematic, animated Rapid KL rail map with a trip planner and timetable-simulated trains.

**Architecture:**
- Pure TypeScript core in `src/lib/`: a GTFS parser → `Network` → schematic `Layout` → `planTrip` router →
  `trainsAt` simulation.
- The page is a server component. It builds the Network at build or revalidate time from the live GTFS zip
  (fflate), falling back to the bundled `data/gtfs/*.txt`, and hands it to client components that draw an
  SVG map, a canvas train layer and the planner UI with GSAP.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind v4, GSAP 3.13 (+ @gsap/react), fflate, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-kl-transit-map-design.md`

## Global Constraints
- Lines: AG, PH (shown as SPL), KJ, KGL, PYL, MR, SA, BRT, in the feed's colours.
- All times are KL time (UTC+8). Service days: MonFri (Mon–Fri, MonThu+Fri merged), Sat, Sun.
- Ignore the calendar's end date (the feed ends 2026-12-31).
- The trains are labelled "Simulated from the official timetable", never "live".
- Walking links with different station names: KL Sentral (KJ) ↔ KL Sentral (MR); KL Sentral (KJ) ↔ Muzium
  Negara (KGL); Bukit Nanas (MR) ↔ Dang Wangi (KJ); Merdeka (KGL) ↔ Plaza Rakyat (AG/SPL); Persiaran KLCC (PYL) ↔
  KLCC (KJ). Same-name stations are interchanges.
- Transfer walk is 4 min by default; 8 min for KL Sentral ↔ Monorail and for the walking links.
- Respect reduced motion. No new services.

## Review Focus
1. **Planning from or to the same station, or between stations of the same interchange:** zero-leg answer,
   no crash. Test in Task 4.
2. **Planning outside service hours (e.g. 01:00):** say there is no service, or plan for the first train.
   Test in Task 4.
3. **The live GTFS download failing at build:** fall back to the bundled data. Test the parser on the
   bundled files; the loader catches errors (Task 6 review).
4. **Station search with case, spaces or sponsor names** ("bandaraya", "kl sentral", "kampung baru"): it must
   find them. Test in Task 2.
5. **Direction labels** ("towards Gombak") must match the direction travelled. Test in Task 4.

---

### Task 1: Scaffold + GTFS parsing
- Files:
  - config copied from github-skyline (`package.json` with `fflate` added, tsconfig, vitest, postcss, next
    config)
  - `data/gtfs/*.txt` (bundled feed)
  - `src/lib/gtfs/csv.ts`, `src/lib/gtfs/parse.ts`
  - tests in `tests/lib/gtfs/parse.test.ts`
- Produces:
  - `parseCsv(text): Record<string,string>[]` (BOM-safe)
  - `parseFeed(files: Record<string,string>): Feed` with routes, stops, trips, stopTimes and frequencies, as
    typed arrays of records
- Tests:
  - 8 routes and 187 stops
  - colours `KJ → #D50032`
  - a quoted field with a comma parses
  - a BOM in the header is stripped

### Task 2: Network
- File: `src/lib/network.ts`. Test: `tests/lib/network.test.ts`.
- Produces:
  - `buildNetwork(feed): Network`, where `Network = { lines: Line[]; stations: Station[]; transfers: Transfer[] }`
  - `Line = { id, name, short, color, stops: string[] /* platform ids in direction 0 */, run: number[] /* s between consecutive stops */, dwell: number, headways: Record<ServiceDay, Band[]> }`
  - `Station = { id /* slug */, name /* display */, platforms: { lineId, stopId }[] }`
  - `Band = { from: number; to: number; headway: number }` (seconds since midnight)
  - `searchStations(net, query): Station[]`
  - `serviceDay(date): ServiceDay`
- Tests:
  - KJ has 37 stops in order Putra Heights…Gombak
  - Masjid Jamek has 3 platforms
  - 5 walking links
  - search for "kl sentral", "BANDARAYA" and "kampung baru" each finds its station
  - display names are title case without the sponsor suffix ("KL Sentral", "Kampung Baru", "Bandaraya")
  - `serviceDay` of Fri 2026-12-11 is MonFri, and Sun is Sun

### Task 3: Schematic layout
- File: `src/data/layout.ts` (hand-tuned key nodes + per-line paths). Test: `tests/data/layout.test.ts`.
- Produces:
  - `LAYOUT: { stations: Record<stationId, {x,y}>; lines: Record<lineId, {x,y}[] /* polyline incl. bends */> }`
  - `layoutFor(net)` that places every station
- Tests:
  - every station has a position
  - every polyline segment is octilinear (0/45/90° within 0.5°)
  - each line's polyline passes through its stations in order
  - no two different stations closer than 14 units

### Task 4: Router
- File: `src/lib/route.ts`. Test: `tests/lib/route.test.ts`.
- Produces:
  - `planTrip(net, fromStation, toStation, when: Date): Trip | null`, where
    `Trip = { legs: Leg[]; walks: Walk[]; minutes: number; arrive: Date; firstWait: number }`
  - `Leg = { lineId; from; to; stops: string[]; towards: string; rideSec; waitSec }`
- Tests:
  - KL Sentral→KLCC is 1 leg on KJ towards Gombak
  - TRX→Titiwangsa is 1 leg on PYL
  - Pasar Seni→Bukit Bintang goes via KGL
  - Kajang→Gombak has 1 transfer
  - same station → `legs.length === 0`
  - 01:00 → `null`
  - every leg's `towards` is the terminus in the direction of travel

### Task 5: Simulation
- File: `src/lib/trains.ts`. Test: `tests/lib/trains.test.ts`.
- Produces:
  - `trainsAt(net, when): TrainPos[]`, where `TrainPos = { lineId; dir: 0|1; from: number; to: number; t: number /* 0..1 between stop indices */ }`
  - `nextDepartures(net, stationId, when, n): { lineId; towards; inSec }[]`
- Tests:
  - at a weekday 08:00 KJ has about runtime/headway trains per direction (±1)
  - none run at 01:00
  - positions advance with time
  - the next departure is ≤ the headway

### Task 6: UI
- Files:
  - `src/app/page.tsx` (server: load network with fallback, revalidate 86400)
  - `src/app/layout.tsx`, `globals.css`
  - components `TransitApp.tsx`, `MapView.tsx` (SVG + pan/zoom), `TrainLayer.tsx` (canvas),
    `Planner.tsx`, `StationSearch.tsx`, `TripResult.tsx`, `StationCard.tsx`, `LinePicker.tsx`
  - `src/lib/loadNetwork.ts`
- Behaviour per spec:
  - the intro draws the lines in
  - the route draws with GSAP (`strokeDashoffset`), the rest dims, and a dot travels the route
  - URL `?from&to`
  - dark mode
  - reduced motion
- Component tests (jsdom):
  - StationSearch filters as you type
  - TripResult lists legs with the line names and "towards" text

### Task 7: README, verify, zip
- Preview the map layout offline (render the SVG from the layout with Playwright).
- Write the README, run the full suite, and zip without `node_modules`, `.next` or `.git`.
