# First-rider features: Near me, directions, Ride with me — Design

Date: 2026-12-17 · Status: draft for approval

## Why

Many people have never ridden the LRT/MRT. They don't know which station is near them, how to get there, which platform to stand on, or when to get off. KL Transit Map already plans trips. This round takes a newbie from where they're standing all the way to the exit.

## What the rider gets

1. **Nearby stations ("Stesen berdekatan")**: a 📍 button opens a sheet listing the 5 nearest stations. Each shows its name, line badges, ♿ when every platform is step-free, the straight-line distance and an estimated walk (e.g. "650 m · ~9 min walk"). Stations more than 2.5 km away show "far: drive or e-hailing" instead of a walk time. There is a "♿ step-free only" toggle. Each station has three actions: **Directions**, **From here** and **To here**. Tapping the name selects the station on the map.
2. **"From: my location"**: a 📍 chip on the From field. The app takes the 3 nearest stations and plans from each (start time = now + walk), then picks the one that arrives first. The trip result gets a first row: "🚶 Walk to Masjid Jamek · ~9 min · Directions".
3. **Directions**: a small menu opens the rider's own maps app at the station's coordinates:
   - Google Maps, walking: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lon>&travelmode=walking`
   - Apple Maps, walking (listed first on iPhone/iPad): `https://maps.apple.com/?daddr=<lat>,<lon>&dirflg=w`
   - Waze, driving: `https://waze.com/ul?ll=<lat>,<lon>&navigate=yes`
4. **Ride with me ("Bimbing saya")**: a button on every planned trip. It opens a full-screen, one-step-at-a-time guide:
   - Walk to the station (only when the trip started from my location), with Directions.
   - Enter: tap a Touch 'n Go / bank card at the gate, or buy a token, with a link to the guide's "How to pay".
   - Platform: "Line badge · go to the platform **towards Gombak** · next train 10:42".
   - Ride: "**3 stops left** · next: Bandaraya", with the leg's stops listed and a tick next to each one already passed.
   - Change (for each interchange): "Change to the Kelana Jaya line · about 4 min walk", then the next platform step.
   - Arrive: "Get off at Titiwangsa. Follow the exit signs and tap out."
   - The current step follows the clock, using the same timetable as the planner. **Back/Next** buttons let the rider move it by hand at any time.
   - **One stop before** each get-off and change, the app shows a banner and plays a short chime. It also vibrates on Android; iPhone browsers can't vibrate. While the guide is open the screen stays on (Wake Lock) where the phone supports it.
5. **First-time card**: on a first visit only, a card asks "Pertama kali naik tren?" with buttons for **Panduan** (guide), **Stesen berdekatan** and **Tutup** (close). Once closed, it never comes back.

Everything is in BM and English, like the rest of the app.

## Rules

- **Location stays on the phone.** It's read only when the rider taps 📍 and is never sent to the server or stored. Report locations keep their current rounding, unchanged.
- **Walk estimate**: straight-line distance × 1.3 (streets aren't straight) at 75 m a minute, rounded up to a whole minute. It's always labelled "~", because it's an estimate.
- **Location problems**: if location is denied or unavailable, the rider gets a friendly message and can still pick a station by hand. Nothing breaks.
- **No paid services, no API keys, no new server code.**

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Open Google Maps / Apple Maps / Waze for directions; Ride with me follows the timetable plus manual Back/Next | Free, no keys, uses navigation people already trust; the step can be off if the train is late (the rider taps Next) |
| B | Draw walking routes inside the app (MapLibre + a routing service) | Needs a real street map instead of the diagram, plus a paid or self-hosted routing service; much more work |
| C | Ride with me follows GPS | GPS is unreliable underground and drains battery; might come later as an assist |

## Built as

Pure, tested functions in `src/lib/`:
- `nearby.ts`: `nearestStations(stations, at, n, opts)` and `walkEstimate(m)`
- `directions.ts`: `directionLinks(station, platform)`
- `guide/steps.ts`: `buildSteps(net, trip, startWalk?)` and `stepAt(steps, nowSec)`

New components: `NearbySheet`, `DirectionsMenu`, `RideWithMe` and `FirstTimeCard`, plus small edits to `TransitApp`, `TripResult` and the i18n files.
