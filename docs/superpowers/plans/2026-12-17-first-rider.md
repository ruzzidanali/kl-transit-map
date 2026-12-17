# First-rider features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Help a first-time rider find a nearby station, get directions to it, and ride step by step to the exit.

**Architecture:** Pure, tested functions in `src/lib` (nearby stations, walk estimate, directions links, planning from the rider's location, guide steps) and four new client components wired into `TransitApp` and `TripResult`. There is no server code.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, GSAP, vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-first-rider-design.md`

## Global Constraints

- The rider's location is read only on a tap, is never sent or stored, and is not rounded for these features. It stays in memory.
- Walk estimate: `ceil(distance × 1.3 / 75)` minutes. Over 2,500 m the station counts as "far".
- Nearby: 5 stations. "From my location" compares the 3 nearest.
- Directions URLs exactly as in spec §3. Apple Maps is listed first on iOS / iPadOS.
- Every new string is in both `src/i18n/en.ts` and `src/i18n/ms.ts`.
- Guide links point to `/guide#h-pay-gates` and `/guide#h-first-ride`.

## Review Focus

1. **Location denied, unavailable or timed out:** the rider sees a message and nothing else changes. (Task 7 UI, `locate()` helper.)
2. **Rider outside the Klang Valley** (e.g. Penang): Nearby shows the 5 nearest anyway, all marked far, and "From my location" still works. (Task 1 test `far stations are marked far`.)
3. **A trip with no legs** (same station, or walking only): Ride with me shows just the walk/arrive steps and never crashes. (Task 3 test `empty trip`.)
4. **Clock past the trip's end, or before its start:** `stepAt` clamps to the first or last step. (Task 3 test.)
5. **Trip planned for a later time ("leave at"):** the guide follows the trip's own times, and the "now" position is clamped to the first step until then. (Same clamp test.)

---

### Task 1: Nearby stations and walk estimate
**Files:** Create `src/lib/nearby.ts`, Test `tests/lib/nearby.test.ts`
**Produces:** `walkEstimate(m: number): { minutes: number; far: boolean }`; `nearestStations(stations: Station[], at: {lat:number;lon:number}, n = 5, opts?: { stepFreeOnly?: boolean }): { station: Station; metres: number; minutes: number; far: boolean }[]` (sorted by metres).
- [ ] Tests: `walkEstimate(500)` → `{minutes: 9, far: false}`; `walkEstimate(2600).far === true`; nearest to KL Sentral's coordinates puts KL Sentral first with metres < 50; `stepFreeOnly` returns only `stepFree` stations; at Georgetown (5.414, 100.329) 5 results, all `far`.
- [ ] Run (red) → implement → run (green) → commit `feat: nearby stations`.

### Task 2: Directions links
**Files:** Create `src/lib/directions.ts`, Test `tests/lib/directions.test.ts`
**Produces:** `type MapsLink = { app: "apple" | "google" | "waze"; mode: "walk" | "drive"; url: string }`; `directionLinks(p: {lat:number;lon:number}, ios: boolean): MapsLink[]` (google, apple, waze; apple moved first when `ios`); `isIOS(ua: string, maxTouchPoints: number): boolean` (iPhone/iPad/iPod, or "Macintosh" with touch > 1).
- [ ] Tests: the exact URLs for (3.134, 101.686); ordering on iOS; `isIOS` for an iPhone UA, an iPad-as-Mac UA with touch 5, desktop Mac with touch 0 → false.
- [ ] Red → green → commit.

### Task 3: Ride-with-me steps
**Files:** Create `src/lib/guide/steps.ts`, Test `tests/lib/guideSteps.test.ts`
**Consumes:** `Trip`, `Leg`, `Walk` from `@/lib/route`; `Network` from `@/lib/network`.
**Produces:**
```ts
type StartWalk = { stationId: string; minutes: number };
type Step =
  | { kind: "walkTo"; stationId: string; minutes: number; at: number }
  | { kind: "enter"; stationId: string; at: number }
  | { kind: "platform"; leg: number; lineId: string; towards: string; stationId: string; depart: number; at: number }
  | { kind: "ride"; leg: number; lineId: string; stops: { stationId: string; time: number }[]; at: number; until: number }
  | { kind: "change"; fromLeg: number; stationId: string; toStationId: string; seconds: number; at: number }
  | { kind: "exit"; stationId: string; at: number };
buildSteps(net: Network, trip: Trip, start?: StartWalk): Step[]
stepAt(steps: Step[], nowSec: number): number            // index, clamped
rideProgress(step: Extract<Step,{kind:"ride"}>, nowSec: number): { passed: number; left: number; next: string | null; alightSoon: boolean }
```
- The time at each stop: `leg.depart - dir.depart[fromIdx] + dir.arrive[k]` (the first stop uses `leg.depart`).
- `at` is when the step begins: walkTo = trip.start − walk, enter = first leg depart − wait − 60 s, platform = depart − wait, ride = depart, change = previous leg's arrive, exit = trip.arrive.
- `alightSoon` is true when the next stop is the last one in the leg.
- [ ] Tests (real network, Wed 10:00): Kajang → Gombak gives steps in the order `[enter, platform, ride, change, platform, ride, …, exit]`; a KL Sentral → KLCC ride has stops starting with KL Sentral and ending with KLCC, with strictly increasing times; `stepAt` before the start → 0 and after the end → last index; `rideProgress` halfway reports `left > 0` and on the last segment `alightSoon === true`; an empty trip (same station) → `[exit]`; with a `start` walk the first step is `walkTo`.
- [ ] Red → green → commit.

### Task 4: Plan from my location
**Files:** Create `src/lib/fromHere.ts`, Test `tests/lib/fromHere.test.ts`
**Consumes:** `nearestStations` (Task 1), `planTrip` (`@/lib/route`).
**Produces:** `planFromHere(net, at, toStation: string, when: Date, plan = planTrip): { trip: Trip; start: StartWalk } | null`. It tries the 3 nearest stations; each is planned leaving `when + walk minutes`, and the earliest `trip.arrive` wins. When the destination is itself among them, it returns a zero-leg trip with a walk start.
- [ ] Tests: a point beside Masjid Jamek to KLCC → start station is one of the 3 nearest and `start.minutes ≥ 1`; at the destination's own coordinates → `trip.legs.length === 0`.
- [ ] Red → green → commit.

### Task 5: First-time card flag
**Files:** Modify `src/lib/store.ts`, Test `tests/lib/store.test.ts`
**Produces:** `Saved.firstTimeDismissed?: boolean`, loaded as `p.firstTimeDismissed === true`.
- [ ] Test: round-trips true; a missing field → false. Red → green → commit.

### Task 6: Strings
**Files:** Modify `src/i18n/en.ts`, `src/i18n/ms.ts`
Add keys `near.*`, `dir.*`, `ride.*`, `first.*` (the copy follows spec §2–5). The existing i18n parity test must pass.
- [ ] Run the i18n tests → commit.

### Task 7: UI wiring
**Files:** Create `src/components/DirectionsMenu.tsx`, `NearbySheet.tsx`, `RideWithMe.tsx`, `FirstTimeCard.tsx`, `src/lib/locate.ts` (`locate(): Promise<{lat;lon} | "denied" | "unavailable">`, 15 s timeout). Modify `TransitApp.tsx` (📍 Nearby button and sheet; "📍 My location" chip above From; state `startWalk`; the trip uses `planFromHere` when From is "here"; first-time card; Ride with me overlay) and `TripResult.tsx` (optional `startWalk` row with Directions, and an `onGuide` button "🧭 Bimbing saya").
- RideWithMe uses `buildSteps`/`stepAt`/`rideProgress` with a 1 s clock, Back/Next (manual override until the clock passes it), the Screen Wake Lock API inside try/catch, and on `alightSoon` turning true: `navigator.vibrate?.(…)` plus a Web Audio chime, once per leg. GSAP slides the step in and respects reduced motion.
- [ ] Lib tests all green; typecheck/build happen on the user's machine (no node_modules here) → commit.
