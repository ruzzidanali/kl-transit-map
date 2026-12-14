# KL Transit Map

An interactive map of Kuala Lumpur's Rapid KL rail network (LRT, MRT, Monorail and BRT Sunway) with a trip planner, live rider reports, and a first-timer guide. In **Bahasa Melayu and English**.

## Features

- **Trip planner**:
  - Fastest route with each train's line, which way to board ("towards Gombak"), waits, changes and arrival.
  - Plan for now, for a leave time, or with **arrive by** ("be at KLCC by 09:00" gives the latest train to catch).
  - The route draws itself on the map with GSAP, and the link can be shared.
- **Rider reports, Waze-style, with no sign-in**:
  - Riders at a station report Packed, Delayed, Breakdown / closed, Normal or Other, with an optional note.
  - Other riders tap **Still there** or **Cleared**.
  - A report is confirmed by a second rider, clears with two Cleared, and expires after 30 minutes.
  - Confirmed delays add 10 minutes to the trip. Confirmed closures make the planner go around the station.
- **Live alerts**: new reports on your trip, or at stations and lines you follow, slide in within seconds, with **Re-plan**.
- **Saved on your phone only**:
  - What's saved: saved trips, followed stations and lines, language and theme.
  - There's no account, and nothing personal goes to the server.
- **First-timer guide** (`/guide`):
  - Two paths, *I'm Malaysian* and *I'm visiting*.
  - Covers paying, passes and prices, discounts, a first ride step by step, rules, and first and last trains.
  - Every section shows its sources and the date it was checked.
- **Trains on the map** are simulated from the official timetable (not GPS), and the app says so.
- **Optional**: official @MyRapidKL posts on X shown as "Official" reports.

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS 4, GSAP, and Supabase (database + live updates).

## Run it

```bash
npm install
npm test
npm run build
npm run dev        # http://localhost:3000
```

Everything works with **no environment variables**. Live reports then show as "unavailable".

## Turn on live reports

1. **Supabase.**
   - Create a free project at supabase.com.
   - Open **SQL Editor**, paste `supabase/migrations/0001_reports.sql`, and run it.
   - From **Project Settings → API** copy the project URL, the `anon` key and the `service_role` key.
2. **Cloudflare Turnstile** (free, invisible bot check).
   - In the Cloudflare dashboard → Turnstile, add a widget for your Vercel domain (and `localhost`).
   - Copy the site key and the secret key.
3. **Vercel → Settings → Environment Variables.** Add the names from `.env.example`:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase `anon` key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` key (server only; never put it in a `NEXT_PUBLIC_` variable) |
   | `HASH_SALT` | any long random string |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile site key |
   | `TURNSTILE_SECRET_KEY` | Turnstile secret key |
   | `CRON_SECRET` | any long random string |

   Redeploy after adding them. The daily cleanup (`vercel.json`) deletes reports older than 24 hours.

For local development, put the same values in `.env.local`.

### Optional: official @MyRapidKL posts

- Add `X_BEARER_TOKEN` (X API, pay-per-use) in Vercel.
- In GitHub → Settings → Secrets and variables → Actions, add `SITE_URL` (your Vercel URL) and `CRON_SECRET` (the same value as in Vercel).
- `.github/workflows/official-sync.yml` then calls the sync every 5 minutes. Without the token, it does nothing.

## Privacy

- **Stays on the phone:** saved trips, followed stations and lines, recent searches, language and theme.
- **What a report sends:** station, line, type, note, and a random code made on the phone.
- **Hashing:** that code and the network address are stored only as salted SHA-256 hashes.
- **Location:** sent once per report, compared with the station (within 400 m), then discarded.
- **Deletion:** reports are deleted after 24 hours.

The full text is at `/privacy`.

## How it works

| Part | Where |
| --- | --- |
| GTFS parsing, network, interchanges, walking links | `src/lib/gtfs/`, `src/lib/network.ts`, `src/lib/loadNetwork.ts` |
| Timetable and trip planner (time-dependent Dijkstra, change penalty, report effects) | `src/lib/schedule.ts`, `src/lib/route.ts` |
| Arrive by (binary search on departure time) | `src/lib/arriveBy.ts` |
| Report rules: confirm, clear, hide, expiry, effects, alerts | `src/lib/reports/` |
| Report API: location, bot and rate checks | `src/server/`, `src/app/api/` |
| Phone-only storage, languages | `src/lib/store.ts`, `src/i18n/` |
| Guide content (with sources) | `src/data/guide.ts` |
| UI | `src/components/` |

## Data

- **Timetables:** Prasarana GTFS Static via [data.gov.my](https://developer.data.gov.my/realtime-api/gtfs-static), refreshed daily, with a bundled fallback in `data/gtfs/`.
- **Rail positions:** Rapid KL publishes no live rail positions, so the trains shown are simulated from the timetable.
- Not affiliated with Prasarana or Rapid KL.
