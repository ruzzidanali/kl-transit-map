# KL Transit Map v2: arrive-by, rider reports, live alerts, first-timer guide

Status: draft for approval · 2026-12-09 · builds on v1 (`2026-12-09-kl-transit-map-design.md`)

## Why

v1 is a portfolio piece that works. Ruzzidan wants it to become something real riders use every day, both people who take Rapid KL rail daily and first-timers, and later to ship it to the App Store and Play Store. Rapid KL publishes no live rail delay data (data.gov.my realtime covers buses and KTMB only), so the people on the platform are the best source of "what is happening now". The model is Waze: riders report, other riders confirm or clear, and everyone on that route is told.

## Goals (this round: the website)

1. **Arrive by.** "I need to be at KLCC by 09:00" gives the latest departure that still arrives in time.
2. **Bahasa Melayu and English** across the whole app, with a switch.
3. **First-timer guide** with two paths: *I'm Malaysian* and *I'm visiting*. It covers how to pay, passes and prices, concessions, and tips.
4. **Saved on the phone only.** Saved trips (e.g. Home → Work), favourite and followed stations and lines, recent searches, and settings are kept in the browser's storage. There is no account and no server copy. Uninstalling or clearing site data removes them, and they do not move between devices.
5. **Rider reports without sign-in.**
   - Report types: Packed, Delayed or not moving, Breakdown or closed, Normal, Other, each with an optional short note.
   - Other riders tap **Still there** or **Cleared**.
   - Reports appear live on the map, on station cards and on any planned trip that passes them.
6. **Live in-app alerts.** A new report reaches every open copy of the app within a few seconds. If it touches a followed station or line, or the current trip, a banner appears.
7. **Trip times that account for reports.** Confirmed reports change the planner's result, and the trip says why.
8. **Official posts (optional).** If an X API key is configured, @MyRapidKL posts come in as "Official" reports.

## Next round (not this round)

- An App Store and Play Store app: the same code wrapped with Capacitor, plus push notifications through Firebase Cloud Messaging *topics*. Each station and line is a topic. The phone subscribes anonymously, and the server sends to topics without knowing who follows them. The phone decides whether to show an alert, e.g. not during quiet hours or outside usual travel times, which are known only on the phone.
- Website push is out of scope because it is unreliable on iPhone.

## Non-goals

- Accounts, sign-in or profiles.
- Photos and voice clips in reports. Photos come later, hidden until a second rider confirms; voice comes last.
- Reading Instagram or Threads (no usable API for other accounts; scraping breaks their terms).
- Per-trip fares: the GTFS feed has no fare tables.
- KTM, LRT3 and buses.

## Anti-goals (failure even if it "works")

- Any personal data on the server: names, phone numbers, saved trips, followed stations, precise locations.
- Showing an unconfirmed rider report as fact, or a rider report as official.
- The map or planner breaking when the reports backend is down. Reports degrade to "Live reports unavailable"; everything from v1 keeps working.
- Wrong prices with no date on them. Every price and rule in the guide shows "last checked" and its source.
- Spam turning the map into noise.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | One Next.js app + Supabase (Postgres + Realtime). Capacitor wrapper for the stores next round. | One codebase for web and apps; feels like a very good web app rather than fully native. |
| B | Next.js + Upstash Redis + Pusher/Ably | Three services and three sets of keys, no file storage, no gain at this size. |
| C | Separate React Native/Expo app | Most native feel and widgets, but two codebases and every feature built twice. |

Ruzzidan chose A.

## Decisions made with Ruzzidan

- No sign-in, for reading or reporting.
- Personal data is stored only on the phone.
- First-timers means both Malaysians and visitors, so the app is in BM and English.
- Notifications: in-app live alerts now, store-app push later.
- Waze-style confirm or clear, with reports expiring.

## Design

### 1. Arrive by

- The planner panel's "Leave" control gains a third mode: **now / leave at… / arrive by…**. The URL gets `?by=HH:MM` alongside `?at=`.
- Algorithm (builder's choice of details):
  - Search for the latest departure time `T` in `[target − 4 h, target]` for which `planTrip(from, to, T)` arrives at or before the target.
  - The planner is FIFO (leaving later never arrives earlier), so a binary search on `T` to 30 s resolution works.
  - Then re-plan at `T` and show "Leave by 08:32 · arrive 08:54 (6 min early)".
- If no trip arrives in time (e.g. before first trains), say so and offer the earliest arrival.
- Report effects (§5) apply to arrive-by too.

### 2. Languages

- Two dictionaries, `ms` and `en`, with the same keys.
- The language comes from the saved choice, then the browser language (`ms*` → ms), then English. A switch sits in the top bar.
- Station names stay official (they are already mostly Malay). Line names are translated: "Laluan Kelana Jaya" / "Kelana Jaya Line".
- Dates and times are 24 h in both languages.
- A test fails if the two dictionaries' keys differ.

### 3. First-timer guide

- Route `/guide` with a chooser, **Saya rakyat Malaysia / I'm Malaysian** and **Saya pelancong / I'm visiting**, and a sheet linked from the planner ("First time on the train?").
- Content lives in typed data files: section, text in both languages, `sources[]` (URLs) and `lastChecked` (date). Each section shows "Last checked 9 Dec 2026 · source".
- Sections, filled by the builder from official sources (myrapid.com.my first, then reputable news), never from memory:
  - **How to pay:** Touch 'n Go card, MyKad with Touch 'n Go, single-journey tokens, and any contactless bank-card support if official sources confirm it.
  - **Passes and prices:** for Malaysians, My50 and Rapid Kota; for visitors, Rapid Kembara and the Rapid monthly pass. Include concessions (Pelajar, Emas, Mesra) on the Malaysian path.
  - **Your first ride, step by step:** buy or top up, tap in, platform direction ("towards …" the same as the planner), change trains, tap out.
  - **Tips:** peak hours, women-only coaches where they exist, the step-free routes the app already knows, the walking links (KL Sentral ↔ Muzium Negara, Bukit Nanas ↔ Dang Wangi, Merdeka ↔ Plaza Rakyat, Persiaran KLCC ↔ KLCC), and the first and last train of each line. These are computed from the GTFS timetable, not typed in.
  - **Etiquette and rules:** taken from official sources.
- Facts the builder cannot confirm from a source are left out, not guessed.

### 4. Stored on the phone

- One versioned `localStorage` record (`kl-transit:v1`), wrapped in try/catch so a blocked store means "nothing saved" rather than a crash:
  - `savedTrips[{label, from, to}]`
  - `following{stations[], lines[]}`
  - `recent[]`
  - `lang`
  - `theme`
  - `deviceId` (random UUID, see §5)
- **Saved trips:** a star on the trip result saves it with an editable label, and saved trips are listed at the top of the planner.
- **Follow:** a bell on station cards and on the line picker. Saving a trip also follows its stations and lines.
- A "Clear my data on this phone" button sits in settings.

### 5. Rider reports

#### Creating a report

- Entry points: **Report** on the station card, plus a floating report button when the phone is near a station.
- Pick a type and optionally a line at that station and a note of 140 characters or fewer. Then send.
- **Location check:** the browser asks for location once per report. The server accepts the report only if the phone is within 400 m of that station, using GTFS coordinates. Coordinates are checked and discarded, never stored. If location is denied, the user cannot report but can still confirm or clear.
- **Bot check:** Cloudflare Turnstile (invisible). It is skipped in development when its keys are absent.

#### Limits

- At most 3 reports per device per hour and 1 per station per device per 15 min.
- At most 20 reports per network address per hour.
- The server stores only a salted hash of the device ID and of the IP.

#### Notes

- Notes go through a profanity filter (BM + EN word list), and links are stripped.
- Anyone can tap **Flag**. A report is hidden after 3 flags from different devices.

#### Duplicates

*(my call)* A new rider report with the same station, kind and line as an active report is not a new row. It counts as a **Still there** from that device. Official posts are always their own row.

#### Confirm or clear (no location needed)

- One vote per device per report.
- **Status:**
  - *Unconfirmed:* 1 rider.
  - *Confirmed:* 2 or more distinct devices within 15 min (report + Still there), or official.
  - *Cleared:* 2 Cleared votes, or one Cleared from the reporter.
- **Conflicting votes** *(my call)*: only votes from the last 15 minutes count. A report is cleared when that window has at least 2 Cleared votes, or the reporter's Cleared, and at least as many Cleared as Still there. A later Still there can reopen a cleared report while it has not yet expired.
- **Expiry:** 30 min after the last report or Still there, or immediately when cleared. Rows are deleted after 24 h.

#### Effects on trips (pure function, unit-tested)

**When effects apply** *(my call)*: only to legs that depart within the report's remaining active window, which is ≤ 30 min from now, or ≤ 60 min for official reports. Trips planned for later only get a note: "Reported at 08:05 — may be cleared by then".

**"Through a station" means any of these:**
- riding past it,
- boarding there,
- alighting there,
- changing there.

A confirmed closure at the rider's own start or end station has no workaround. In that case, show the trip with a red warning and suggest the nearest walking-link station if one exists.

| Type | Unconfirmed | Confirmed |
|---|---|---|
| Packed | note on trip | note on trip |
| Delayed / not moving | note on trip | +10 min on legs that ride through that station on that line (or any line there if none given) |
| Breakdown / closed | note on trip | the planner avoids riding through or changing at that station on that line. If no other trip exists, show the original with a red warning. |
| Normal | — | (cancels nothing; shown in history) |
| Other | note on trip | note on trip |

#### Display

- A badge on the station marker, coloured by the worst active confirmed type and paler when unconfirmed.
- A list on the station card with age ("6 min ago"), count ("3 riders") and Still there / Cleared / Flag.
- Rider reports are always labelled "Rider report" and official ones "Official · @MyRapidKL" with a link.

### 6. Live alerts in the app

- The client subscribes to Supabase Realtime for inserts and updates on `reports`. It uses the stored status and applies expiry locally.
- **Banner** when a report newly becomes visible and touches:
  - the current trip,
  - a followed station or line, or
  - the open station card.

  It shows **Re-plan** (when on a trip) and Still there / Cleared.
- Banners are not repeated for the same report. They respect reduced motion and are announced politely to screen readers.
- If Realtime disconnects, the client falls back to polling every 60 s and shows a small "reconnecting" dot.

### 7. Official posts (optional)

- When `X_BEARER_TOKEN` is set, a scheduled job reads new posts from @MyRapidKL every 5 minutes.
  - Use `since_id` and the pay-per-use read API, at roughly $0.005 per post read.
  - Vercel Hobby crons run only daily, so use a GitHub Actions schedule or Supabase cron that calls a protected API route.
- Posts are matched to lines and stations by name (BM and EN line names, station display names).
- **Posts naming a line but no station** *(my call)*: stored as a line-wide report (`station_id` null). They show as a banner on the whole line and as a note on trips using it, but never block or delay a trip by themselves.
- A post that matches becomes an official report (confirmed, 60 min expiry, link to the post). Posts that match nothing are ignored.
- With no token, this whole feature is off and nothing else changes.

### 8. Backend

**Supabase tables** (SQL migration in the repo):

- `reports` (**public**, readable): id, station_id (nullable for line-wide official posts), line_id (nullable), kind, note, source ('rider' | 'official'), source_url, created_at, last_seen_at, status ('unconfirmed' | 'confirmed' | 'cleared' | 'hidden'), still_count, cleared_count, flag_count.
- `report_devices` (**private**, no client access): report_id, device_hash, ip_hash. It records who reported, for limits and for the reporter's own Cleared.
- `votes` (**private**): report_id, device_hash, vote ('still' | 'cleared' | 'flag'), created_at, with a unique key on (report_id, device_hash, vote).

*(My call, resolving how the browser sees statuses.)* The API routes run the shared status function on every write and store the result: status, counts and last_seen_at on `reports`. The browser only reads `reports` through Realtime `postgres_changes`, which works because it is a table, not a view. Locally it only applies expiry: hide the report once now is more than 30 min after last_seen_at. Device hashes never leave the server.

**Access rules:**

- Row-level security: anyone may *select* `reports` rows from the last 24 h with status other than hidden. `report_devices` and `votes` have no client policies at all. Nobody may insert or update directly.
- Writes go through Next.js API routes (`POST /api/reports`, `POST /api/reports/[id]/vote`, `POST /api/official/sync`) using the service-role key server-side. These routes do validation, the bot check, the location check, limits and the profanity filter.
- Cleanup of rows older than 24 h: a daily Vercel cron, or Supabase cron.

**Environment variables:**

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`, `HASH_SALT`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`
- `X_BEARER_TOKEN` (optional), `CRON_SECRET`

Ruzzidan creates the Supabase project and sets these in Vercel himself. Keys never pass through chat.

The app must build and run with none of these set: the reports UI then shows "Live reports unavailable".

### 9. Privacy note

A short page `/privacy` in BM and EN says:
- what stays on the phone,
- what a report sends,
- that location is checked and not kept,
- the 24 h deletion.

The store listings will need this next round.

## Constraints

- Next.js 16, TypeScript, Tailwind CSS 4, GSAP (Ruzzidan's standard stack); keep v1's architecture and tests.
- Delivered as a zip. Ruzzidan pushes to GitHub and deploys to Vercel, and Vercel deploys automatically on push.
- Supabase free tier; Cloudflare Turnstile free tier.
- Mobile-first: most use will be on a phone on a platform.

## Left to the builder

- Component structure, banner visuals and the exact copy within the tone above.
- The profanity word list.
- Whether official-post matching uses simple name matching or a small classifier, as long as it errs on the side of ignoring a post.
- The exact layout of the guide.

## Testing

**Unit:**
- arrive-by search, including the case with no trip in time
- report status, expiry and effects
- planner with reports applied (+10 min, avoid a station, no alternative)
- distance check
- limits
- dictionary key parity
- local-storage store (versioning, blocked storage)
- official-post matcher

**API routes** with a mocked Supabase client:
- rejection when too far, over the limit, with a bad bot token or with a bad kind
- acceptance of a valid report

**Components:**
- the report sheet
- the banner appearing for a followed station
- the guide chooser
