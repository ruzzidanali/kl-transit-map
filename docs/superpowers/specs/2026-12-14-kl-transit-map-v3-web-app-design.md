# KL Transit Map v3: installable web app, push alerts, security and trust

Status: draft for approval · 2026-12-14 · builds on v2 (`2026-12-09-kl-transit-map-v2-design.md`)

## Why

Ruzzidan decided against the App Store and Play Store for now: US$99 a year plus US$25 is too much for a free tool. Instead, KL Transit Map stays a **web app that people can install** from the browser.

- He will put it in his portfolio and promote it on **Threads**, so strangers will use it.
- He wants it to be **"full with security and trust"**. His worries, in his words:
  1. that people won't trust their data with it;
  2. fake reports;
  3. a leak of their location;
  4. a leak of their phone details;
  5. hackers getting into their phone through it, or collecting personal things such as gallery or passwords.

The model stays the same as v2: riders report what's happening, Waze-style, without sign-in.

## Goals

1. **Installable app:** a web app manifest plus a service worker.
   - It installs to the home screen, opens full screen, and the map, planner, arrive-by and guide work offline.
   - Android gets an **Install** button. iPhone gets a short "Share → Add to Home Screen" guide, shown once, in BM and English.
2. **Push alerts with the app closed**, for followed stations and lines.
   - iPhone: works only after installing to the Home Screen (iOS 16.4 or later). Android: works in the browser too.
   - Permission is asked only when the rider taps **Turn on alerts**, never on page load.
3. **Answers to each of the five worries** (§Trust below), visible to riders and not just true in the code.
4. **A moderation page for Ruzzidan only**, to hide or delete reports quickly.
5. **Public repo and contact:** link the GitHub repo, plus a way to report a problem or a security issue.

## Non-goals

- App Store or Play Store builds, Capacitor, Firebase.
- Photo or voice reports. Notes stay text-only, so the app never asks for camera, microphone or photos.
- Accounts for riders.
- Analytics of any kind.

## Anti-goals

- Any third-party script beyond Supabase (data) and Cloudflare Turnstile (bot check).
- Storing any rider's exact location, device model or fingerprint, or raw IP.
- Asking for any browser permission other than location (only on Send) and notifications (only on "Turn on alerts").
- A push record outliving the rider's choice: alerts off means the record is deleted.
- Moderation that a stranger could reach by guessing a URL.

## Approaches considered (push)

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Standard Web Push (VAPID) sent from the Vercel server with the `web-push` library. Push subscriptions are kept in Supabase. | Free. No extra company sees users. Our server holds the push address and followed topics, so these need strict deletion rules. |
| B | Firebase Cloud Messaging for web (Google holds the topics) | Server stores nothing, but adds Google's script to every page, a third party for every user, and a looser CSP. |
| C | OneSignal or similar | Easiest, but tracks users and adds scripts. Against the trust goals. |

Ruzzidan left the choice to me; I chose **A**.

Two other decisions, also mine:
- **Hand-written service worker and manifest:** small and easy to audit, with no PWA plugin.
- **Single-admin password login** for moderation, not a full auth system.

## Trust: what each worry gets

### 1. People don't trust the app with their data

- **A "What this app can and can't do" panel** in BM and EN, linked from the panel footer, the privacy page and the install guide:
  - ✓ **Location:** once, only when you press Send on a report, rounded to about 100 m, checked and discarded.
  - ✓ **Notifications:** only if you turn them on. Turn them off and the record is deleted.
  - ✓ **Saved trips and followed stations:** on this phone only.
  - ✗ No access to photos, camera, microphone, contacts, passwords or other apps. The browser doesn't allow it, and the app blocks these permissions itself (see §5).
  - ✗ No sign-in, no ads, no tracking cookies, no analytics.
- **The privacy page** (v2) gains the push section and the rounding detail. It states plainly what the server keeps and for how long.
- **A "Code is public" link** to the GitHub repo, which Ruzzidan makes public.

### 2. Fake reports

- Kept from v2:
  - the location check;
  - the Turnstile bot check on reports and votes;
  - limits per device and per network;
  - confirmation needs a second rider on another network;
  - 3 flags hide a report.
- **Labels:**
  - every rider report reads "Rider report: may be wrong";
  - unconfirmed reports stay faded;
  - official posts are labelled "Official".
- **A notice on the trip result** when reports changed the route, with a "Plan without reports" link.
- **Moderation** (§Moderation) lets Ruzzidan remove abuse within minutes.

### 3. Location leak

- **The phone rounds coordinates to 3 decimal places (about 110 m) before sending.** The server keeps its 400 m check on the rounded value; the rounding error is at most about 80 m.
- **The server never stores or logs coordinates.** A test asserts that the handlers never pass `lat` or `lon` to any repo method or log call.
- **No location on page load,** and no background location, ever.

### 4. Phone details leak

- **Nothing about the device is collected:** no user-agent storage, no fingerprinting, no screen or model data. The random device code and the IP are stored only as salted hashes (v2).
- **Push subscriptions** (new) are the only per-phone record. They hold:
  - the push endpoint and its keys;
  - followed stations and lines;
  - quiet hours;
  - language;
  - created and last-seen dates.

  Deletion rules:
  - on **Turn off alerts**;
  - when the push service reports the endpoint gone (404 or 410);
  - automatically after **30 days** without the app being opened (daily cleanup).

  *My call on what counts as "opened":* when the installed app opens with alerts on, it re-syncs its subscription at most once a day: the same endpoint and topics, which updates `last_seen_at`. That re-sync sends nothing new about the rider, and the privacy page says so. Daily users never lose alerts. Someone who stops using the app is deleted after 30 days and sees "Your alerts were switched off after 30 days unused. Turn on again?" next time.

  No IP and no device code are stored with a subscription.
- **Referrer-Policy `no-referrer`,** so links out (sources, Threads, GitHub) don't tell other sites where the visitor came from.

### 5. Hackers getting into phones through the app

- **Security headers on every response:**
  - **Content-Security-Policy** with a per-request nonce. Scripts may come only from the app itself, `challenges.cloudflare.com` (Turnstile) and nothing else. `connect-src` allows self, the Supabase URL (https and wss) and Turnstile. `frame-src` allows Turnstile only. `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'self'`.
  - **Permissions-Policy:** `camera=(), microphone=(), usb=(), bluetooth=(), payment=(), serial=(), hid=(), display-capture=(), geolocation=(self)`.
  - **Others:** `Strict-Transport-Security` (2 years, includeSubDomains), `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin`, `Referrer-Policy: no-referrer`.
- **No untrusted HTML:** notes are always rendered as text. A test asserts that no component uses `dangerouslySetInnerHTML` with report data.
- **The service worker** caches only same-origin GET responses for the app shell and data. It never caches API POSTs or anything from Supabase.
- **Supply chain:**
  - GitHub Dependabot (npm + Actions) and CodeQL code scanning, both free for public repos;
  - `npm audit --omit=dev` in CI, failing on high or critical issues;
  - exact versions locked in `package-lock.json`.
- **`/.well-known/security.txt`** with a contact address. The contact email is Ruzzidan's choice, set as an env var with a GitHub Issues fallback.

## Push alerts

- **Settings screen "Alerts"** (from the top bar), in BM and EN:
  - on/off;
  - followed stations and lines, with remove buttons;
  - quiet hours (default 23:00–06:00, editable).
  - On iPhone without Home Screen install, it shows the install guide instead of the switch.
- **Subscribe:** `POST /api/push/subscribe` with { subscription, stations, lines, quiet, lang }. It has the Turnstile check, 10 per IP per hour, and upserts by endpoint. **Unsubscribe:** `POST /api/push/unsubscribe` deletes by endpoint. Following or unfollowing while subscribed re-syncs the topics.
- **When to send:** when a report first becomes **confirmed** (rider or official), and not again for the same report.
  - **Audience:** subscriptions following its station, or its line for line-wide or line-tagged reports, and outside their quiet hours (KL time).
  - **Cap:** at most 6 pushes per subscription per hour.
  - **Content:** title "⚠ Breakdown / closed at Masjid Jamek" (in the subscription's language) and body "Rider report · 2 riders · tap to see". Tapping opens `/?station=<id>`, which opens that station's card.
  - **Delivery:** with `web-push` and VAPID, TTL 30 min, urgency high. An endpoint that answers 404 or 410 is deleted.
- **Env vars:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (mailto). Without them, the Alerts screen says alerts are unavailable and everything else works.

## Moderation

- **`/admin`** (noindex, not linked anywhere) shows a password form.
  - `POST /api/admin/login` compares the password with `ADMIN_PASSWORD` using a timing-safe comparison.
  - It allows at most 5 attempts per IP hash per 15 min, stored server-side.
  - On success it sets an HttpOnly, Secure, SameSite=Strict cookie holding an HMAC-signed expiry, valid 12 h, with the key derived from `ADMIN_PASSWORD` + `HASH_SALT`. Changing the password logs everyone out.
- **After login:** reports from the last 24 h, including hidden ones, with station, kind, note, status, counts and age.
  - Buttons: **Hide** (sets hidden and wipes the note, as in v2), **Delete**, and **Hide all from this report's network** (hides every report whose reporter's IP hash matches, for a spam wave).
  - *My call:* "Hide all from this network" first shows how many reports it covers and asks for confirmation, because Malaysian mobile carriers put many phones behind one shared IP.
  - *My call:* an admin Hide **sticks.** It sets a `moderated` flag, and later votes can never un-hide the report; the status rules check that flag first.
  - All admin API routes check the cookie server-side.
- **Logout** clears the cookie.

## Installable app

- **`manifest.webmanifest`:**
  - name "KL Transit Map", short name "KL Transit";
  - `display: standalone`, `start_url: /`, scope `/`;
  - theme and background colours from the paper/night palette;
  - icons at 192, 512 and maskable 512, plus `apple-touch-icon` 180. The icons are generated from a simple original mark: a station-dot rail motif, not Rapid KL branding.
- **Service worker `public/sw.js`:**
  - precaches the app shell on install;
  - network-first for navigations, falling back to the cached page so the map and planner work offline;
  - stale-while-revalidate for same-origin static assets;
  - handles `push` and `notificationclick`.
- **When offline:** the reports area shows "Offline: reports will load when you're back online".
- **Moving saved data into the installed app (iPhone)** *(my call)*:
  - iOS gives the Home Screen app its own storage, separate from Safari's, so saved trips and follows would start empty.
  - The iPhone install hint therefore has a **"Bring my saved trips and stations"** step. It builds a link whose `#fragment` carries the saved trips, followed stations and lines, and language. The rider adds that link to the Home Screen, and the installed app reads the fragment once on first open, saves it locally, then clears it from the URL.
  - URL fragments are never sent to any server.
  - If the rider skips this step, the Alerts screen says "Follow your stations again here".
- **Install prompts:**
  - Android/Chrome: a dismissible **Install app** button from `beforeinstallprompt`.
  - iPhone Safari (not standalone): a one-time hint with the Share icon and the steps, remembered as dismissed in the phone-only store.

## Other trust pages

- **`/terms`** (BM/EN, short):
  - a free community tool, not affiliated with Prasarana or Rapid KL;
  - timetables come from official open data, and train positions are simulated;
  - rider reports may be wrong;
  - don't post personal information;
  - Ruzzidan may remove reports.
- **Footer links:** Privacy · Terms · What this app can do · Code (GitHub) · Report a problem.

## Constraints

- Next.js 16, TypeScript, Tailwind 4, GSAP (Ruzzidan's standard stack), building on v2's code and tests.
- Free tiers only: Vercel Hobby (non-commercial), Supabase, Turnstile. `web-push` is a library, not a service.
- Delivered as a zip; Ruzzidan pushes and deploys. Keys never pass through chat.
- One new Supabase migration file, `0002_push_admin.sql`, with explicit grants as in the fixed `0001`.

## Left to the builder

- Exact visual design of the Alerts screen, the install hint and the moderation table.
- How to apply the CSP nonce. A Next.js `middleware.ts` nonce makes pages dynamically rendered; that's acceptable, since the network load is cached per server instance.
- The icon artwork, within "original, not Rapid KL branding".

## Testing

**Unit:**
- coordinate rounding;
- the handlers never pass coordinates to storage;
- push audience selection: station, line, quiet hours across midnight, the hourly cap, one push per report;
- subscription deletion on 404/410 and after 30 days;
- admin password check, lockout and cookie sign/verify/expiry;
- CSP and security-header builder output;
- manifest validity;
- the dictionaries still match.

**API (MemoryRepo):**
- subscribe and unsubscribe;
- Turnstile is required;
- admin routes reject requests without a valid cookie;
- hide wipes the note.

**Preview:**
- install hint;
- Alerts screen;
- offline reload of the map;
- a notification click opening the station card.
