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

## Installable app and push alerts (v3)

- **Install:** on Android, Chrome offers **Install app**. On iPhone, Safari → Share → **Add to Home Screen**; the app shows these steps. The map, planner and guide work offline.
- **Alerts:** riders tap **🔔 → Turn on alerts**. They then get a notification when a report at a station or line they follow is confirmed, with quiet hours (default 23:00–06:00), at most 6 an hour, and one per report. On iPhone this works only from the installed app (iOS 16.4+).

To turn alerts on:
1. Generate keys: `npx web-push generate-vapid-keys`.
2. In Vercel, add `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:you@example.com`).
3. In the Supabase SQL Editor, run `supabase/migrations/0002_push_admin.sql`.
4. Redeploy.

## Moderation

`/admin` (not linked, not indexed) lets you hide, unhide or delete reports, or hide everything from one network after confirming the count. Set `ADMIN_PASSWORD` (12+ characters) in Vercel.
- Sign-in is limited to 5 tries per 15 minutes.
- The session lasts 12 hours in an HttpOnly cookie.
- Changing the password signs everyone out.

## Security

- **Headers on every page:**
  - a Content-Security-Policy with a per-request nonce: scripts only from this site and Cloudflare Turnstile;
  - connections only to Supabase and Turnstile;
  - Permissions-Policy switching off camera, microphone, USB, Bluetooth, payment and screen capture;
  - HSTS, `nosniff`, `no-referrer`, COOP.
- **No third-party analytics, ads or trackers.** Report notes are always rendered as text.
- **GitHub checks:**
  - Dependabot (npm + Actions);
  - CodeQL;
  - CI that runs tests, the type check and `npm audit --omit=dev --audit-level=high`.
- **Reporting a problem:** `/.well-known/security.txt` points to `SECURITY_CONTACT` or the repo's issues page.
- **Public repo:** to let people check the code, make the repo public and set `NEXT_PUBLIC_REPO_URL` (it adds the Code and Report a problem links).

## Privacy

- **Stays on the phone:** saved trips, followed stations and lines, recent searches, language and theme.
- **What a report sends:** station, line, type, note, and a random code made on the phone.
- **Hashing:** that code and the network address are stored only as salted SHA-256 hashes.
- **Location:** sent once per report, rounded on the phone to about 100 m, compared with the station (within 400 m), then discarded.
- **Push alerts (only if turned on):** the phone's push address, followed stations and lines, quiet hours and language. Deleted when alerts are turned off, when the push service says the address is gone, or after 30 days unused.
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
