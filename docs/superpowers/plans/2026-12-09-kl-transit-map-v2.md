# KL Transit Map v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add arrive-by, BM/EN, a first-timer guide, phone-only saved data, anonymous rider reports with live in-app alerts, report-aware trip times, and optional official @MyRapidKL posts to the v1 app.

**Architecture:**
- **Pure logic in `src/lib`** (arrive-by, report status/effects, planner effects), tested without network.
- **The server owns all writes.** Next.js API routes validate a report, then store it through a small `ReportsRepo` interface. One implementation uses Supabase; the other is in memory and used by the tests.
- **The browser only reads** `reports` through Supabase Realtime, with a polling fallback. With no env vars it shows "Live reports unavailable".

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, GSAP, @supabase/supabase-js 2, Cloudflare Turnstile, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-kl-transit-map-v2-design.md`

## Global Constraints

- No accounts or sign-in. No personal data on the server: no saved trips, no followed stations, no coordinates. Device ID and IP are stored only as `sha256(HASH_SALT + value)`.
- Every UI string goes through `t()`, with keys present in both `ms` and `en`. Station names are not translated.
- The app builds, runs and passes tests with **no** env vars. Reports UI then shows `t("reports.unavailable")`.
- Report rules use these numbers (put them in `src/lib/reports/rules.ts` as constants):
  - REPORT_RADIUS_M 400
  - ACTIVE_MIN 30, OFFICIAL_ACTIVE_MIN 60
  - CONFIRM_WINDOW_MIN 15
  - DEVICE_PER_HOUR 3, DEVICE_STATION_PER_15MIN 1, IP_PER_HOUR 20
  - FLAGS_TO_HIDE 3
  - DELAY_MIN 10
  - NOTE_MAX 140
  - RETAIN_HOURS 24
- The guide's facts come from sources fetched during the task. Each section carries `sources[]` and `lastChecked: "2026-12-09"`. A fact with no source is left out.
- Delivered as a zip. The user deploys it. Keys never appear in chat or in the repo.

## Review Focus

1. **Location denied or unavailable on report:** the sheet explains it and still allows Still there / Cleared. Test in Task 6 (`ReportSheet` shows the location-denied message).
2. **Supabase down or env missing at runtime:** the planner and map keep working, and the reports UI shows unavailable. Test in Task 5 (`createReportsClient(undefined)` returns the offline client) and Task 4 (API returns 503 when no repo).
3. **Arrive-by target before the first train or after the last:** a clear message plus the earliest arrival. Test in Task 2.
4. **Blocked storage (Safari private mode, quota):** nothing is saved, no crash. Test in Task 1.
5. **A report at the trip's own start or end station that blocks it:** the original trip with a red warning, not "no route". Test in Task 3.

---

### Task 1: Phone-only store and BM/EN

**Files:**
- Create: `src/lib/store.ts`, `src/i18n/en.ts`, `src/i18n/ms.ts`, `src/i18n/index.tsx`
- Modify: `src/components/*.tsx` (replace literal UI strings with `t()`), `src/components/TransitApp.tsx` (language switch next to the theme button; theme now saved through the store)
- Test: `tests/lib/store.test.ts`, `tests/i18n/parity.test.ts`

**Interfaces:**
- Produces:
  - `type Saved = { v: 1; savedTrips: { label: string; from: string; to: string }[]; following: { stations: string[]; lines: string[] }; recent: string[]; lang: "ms" | "en" | null; theme: "light" | "dark" | null; deviceId: string }`
  - `loadSaved(storage?: Storage | null): Saved`: never throws. Default values on missing or corrupt data. A new `deviceId` comes from `crypto.randomUUID()`.
  - `saveSaved(s: Saved, storage?: Storage | null): boolean`: false if storage throws.
  - `clearSaved(storage?)`
  - The store key is `"kl-transit:v1"`.
  - `type Dict = typeof en`
  - `I18nProvider({lang, children})`, `useT(): (key: keyof Dict, vars?: Record<string, string | number>) => string`. `{name}` placeholders are filled from `vars`.
  - `pickLang(saved: "ms" | "en" | null, navigatorLang: string): "ms" | "en"`

- [ ] **Step 1: Write failing tests.**
  - `store.test.ts`: round-trip save/load; corrupt JSON gives defaults with a deviceId; a storage whose `getItem` and `setItem` throw gives defaults and `saveSaved` → false; `clearSaved` removes the key.
  - `parity.test.ts`: `Object.keys(en).sort()` equals `Object.keys(ms).sort()`, and every value is non-empty.
  - `pickLang(null,"ms-MY")` → `"ms"`; `pickLang(null,"en-US")` → `"en"`; `pickLang("en","ms")` → `"en"`.
- [ ] **Step 2: Run them.** `node /home/claude/skyline-tools/run.js . tests/lib/store.test.ts tests/i18n/parity.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement the store and i18n.** Move all v1 UI copy into `en.ts`/`ms.ts`. Line names come from `line.<id>` keys (e.g. `"line.KJ": "Kelana Jaya Line"` / `"Laluan Kelana Jaya"`).
- [ ] **Step 4: Run** all tests. Expected: PASS. Rebuild the preview (`bash /home/claude/kl-preview/build.sh`) with no page errors.
- [ ] **Step 5: Commit** `feat: phone-only saved data and Bahasa Melayu / English`.

### Task 2: Arrive by

**Files:**
- Create: `src/lib/arriveBy.ts`
- Modify: `src/components/TransitApp.tsx` (Leave select gets `now | at | by`; URL `?by=HH:MM`), `src/components/TripResult.tsx` (a "Leave by HH:MM · arrive HH:MM (N min early)" line when arrive-by)
- Test: `tests/lib/arriveBy.test.ts`

**Interfaces:**
- Consumes: `planTrip(net, from, to, when, effects?)` (Task 3 adds `effects`; arrive-by passes it through).
- Produces: `planArriveBy(net, from, to, target: Date, effects?: Effect[]): { trip: Trip; leaveAt: Date } | { trip: null; earliest: Trip | null }`. It binary-searches `T ∈ [target−4h, target]` to 30 s for the latest `T` where `planTrip(...,T).arrive ≤ klSeconds(target)`. Without one, `earliest = planTrip(net, from, to, target)`.

- [ ] **Step 1: Write failing tests** (Wednesday 2026-12-09, KL time):
  - KL Sentral → KLCC arrive by 09:00. The returned trip arrives ≤ 09:00, and planning 60 s after `leaveAt` arrives after 09:00 or at the next train (the latest-departure property).
  - Kajang → Gombak by 09:00: the arrival is ≤ 09:00 and the legs chain.
  - By 05:30 (before the first trains) gives `{ trip: null }` with `earliest.legs[0].depart ≥ 6*3600`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `planArriveBy`, then the UI mode, the URL param and the TripResult line (copy keys `trip.leaveBy`, `trip.early`, `trip.noneInTime`).
- [ ] **Step 4: Run all tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: arrive-by planning`.

### Task 3: Report rules and report-aware planning

**Files:**
- Create: `src/lib/reports/rules.ts`, `src/lib/reports/status.ts`, `src/lib/reports/effects.ts`
- Modify: `src/lib/route.ts` (optional `effects` param)
- Test: `tests/lib/reports/status.test.ts`, `tests/lib/reports/effects.test.ts`, `tests/lib/route.test.ts` (new cases)

**Interfaces:**
- Produces:
  - `type ReportKind = "packed" | "delayed" | "closed" | "normal" | "other"`
  - `type Report = { id: string; stationId: string | null; lineId: string | null; kind: ReportKind; note: string | null; source: "rider" | "official"; sourceUrl: string | null; createdAt: number; lastSeenAt: number; status: "unconfirmed" | "confirmed" | "cleared" | "hidden"; stillCount: number; clearedCount: number; flagCount: number }`. Times are epoch ms.
  - `type Vote = { device: string; vote: "still" | "cleared" | "flag"; at: number }`
  - `computeStatus(r: { source; reporter: string; createdAt: number; votes: Vote[] }, now: number): Pick<Report, "status" | "stillCount" | "clearedCount" | "flagCount" | "lastSeenAt">`, applying these rules in order:
    1. Hidden if flags from ≥ FLAGS_TO_HIDE distinct devices.
    2. Official is always confirmed.
    3. Only votes in the last CONFIRM_WINDOW_MIN count. Cleared if (cleared ≥ 2 or the reporter cleared) and cleared ≥ still.
    4. Confirmed if the distinct devices among the reporter and still votes in the window number ≥ 2.
    5. Otherwise unconfirmed.

    `lastSeenAt` = max(createdAt, latest still).
  - `isActive(r: Report, now: number): boolean`: status not cleared or hidden, and now − lastSeenAt ≤ (official ? OFFICIAL_ACTIVE_MIN : ACTIVE_MIN) min.
  - `type Effect = { stationId: string; lineId: string | null; kind: "delay" | "block"; until: number /* KL seconds of day */ }`
  - `effectsFrom(reports: Report[], now: Date): Effect[]`: only active **confirmed** rider or official reports with a station. `delayed` → delay, `closed` → block. `until` = klSeconds(lastSeenAt + active window).
  - `tripNotes(trip: Trip, reports: Report[], now: Date): { reportId: string; stationId: string | null; lineId: string | null; kind: ReportKind; status: Report["status"]; later: boolean }[]`. It covers active reports touching any trip station (or a trip line, for line-wide ones). `later` = the leg there departs after the report's active window.
  - `planTrip(net, from, to, when, effects: Effect[] = [])`. While the edge's time `t ≤ until`:
    - a **block** makes board edges at that station and line (any line if null) return null, and makes ride edges *into* that station return null;
    - a **delay** adds DELAY_MIN·60 to ride edges into that station.
  - `planWithReports(net, from, to, when, reports, now): { trip: Trip | null; notes: ReturnType<typeof tripNotes>; blockedFallback: boolean }`. It plans with the effects. If that gives null, it plans without them; if that succeeds, `blockedFallback = true`.

- [ ] **Step 1: Write failing tests.**
  - **status:**
    - one rider gives unconfirmed;
    - rider + a still from another device within 15 min gives confirmed;
    - a still after 16 min doesn't count;
    - 2 cleared and 1 still gives cleared;
    - a reporter's cleared gives cleared;
    - 3 flags give hidden;
    - official gives confirmed;
    - a still from the reporter's own device doesn't confirm.
  - **isActive:** true at 29 min and false at 31 min for a rider report; an official report is still active at 59 min.
  - **effects:**
    - an unconfirmed report gives no effects;
    - a confirmed `closed` at Masjid Jamek/KJ gives a block;
    - a line-wide official report (stationId null) gives none.
  - **route:**
    - a block on Masjid Jamek KJ means KL Sentral → KLCC (10:00) uses no KJ leg passing Masjid Jamek, or takes another way;
    - a delay at Pasar Seni KJ makes the trip arrive 600 s later than without it;
    - an effect with `until` before the departure changes nothing;
    - a block at KLCC (the destination, all lines) gives `planWithReports` → `blockedFallback: true` with a trip.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all tests.** Expected: PASS (v1's route tests unchanged).
- [ ] **Step 5: Commit** `feat: report status rules and report-aware trip planning`.

### Task 4: Server: repo, checks and API routes

**Files:**
- Create:
  - `supabase/migrations/0001_reports.sql`
  - `src/server/repo.ts`
  - `src/server/memoryRepo.ts`
  - `src/server/supabaseRepo.ts`
  - `src/server/checks.ts`
  - `src/server/profanity.ts`
  - `src/server/handlers.ts`
  - `src/app/api/reports/route.ts`
  - `src/app/api/reports/[id]/vote/route.ts`
  - `src/app/api/cron/cleanup/route.ts`
  - `vercel.json` (cleanup daily 19:00 UTC)
- Modify: `package.json` (add `@supabase/supabase-js@^2`)
- Test: `tests/server/handlers.test.ts`, `tests/server/checks.test.ts`

**Interfaces:**
- Consumes: `computeStatus`, rules, `Report` (Task 3). It also uses network stations (lat/lon) via `loadNetwork`.
- Produces:
  - **`ReportsRepo`:**
    - `findActiveDuplicate(stationId, lineId, kind, sinceMs): Promise<Report | null>`
    - `insertReport(r: Omit<Report, "id">, device: string, ip: string): Promise<string>`
    - `reporterOf(id): Promise<string | null>`
    - `addVote(id, device, vote, at): Promise<void>` (ignores duplicates)
    - `votesOf(id): Promise<Vote[]>`
    - `getReport(id): Promise<Report | null>`
    - `updateComputed(id, fields): Promise<void>`
    - `countReports({ device?, ip?, stationId?, sinceMs }): Promise<number>`
    - `deleteOlderThan(ms): Promise<number>`
  - `getRepo(): ReportsRepo | null`: null when the Supabase env is missing.
  - `distanceM(a: {lat, lon}, b: {lat, lon}): number`: haversine.
  - `hashId(v: string): string`: sha256(HASH_SALT + v), hex.
  - `verifyTurnstile(token: string | undefined, ip: string, fetchFn = fetch): Promise<boolean>`: true when `TURNSTILE_SECRET_KEY` is unset.
  - `cleanNote(s): string | null`: trim, strip URLs, cap at NOTE_MAX, mask profane words with `•`; null if empty.
  - **Handlers:**
    - `handleCreateReport(body, ctx: { repo; ip; now; net; verify }): Promise<{ status: number; json: unknown }>`
    - `handleVote(id, body, ctx)`
  - **Create body:** `{ stationId, lineId?, kind, note?, lat, lon, deviceId, turnstileToken? }`
  - **Vote body:** `{ deviceId, vote }`
  - **Status codes:**
    - 201 `{ id, merged: boolean }`
    - 400 bad input
    - 403 too far or failed bot check
    - 429 over a limit
    - 503 no repo
- **Migration:**
  - Tables `reports` (public columns per spec §8), `report_devices` and `votes`.
  - RLS enabled on all three.
  - Policy: `reports` select for anon where `created_at > now() - interval '24 hours' and status <> 'hidden'`.
  - No policies on the other two.
  - `alter publication supabase_realtime add table reports`.

- [ ] **Step 1: Write failing tests** with `memoryRepo` and a fixed `now`:
  - **valid report at the station's coordinates:** 201, and the stored row has status unconfirmed;
  - **too far:** 403;
  - **checks:**
    - a coordinate 500 m away fails, 300 m passes (`distanceM` within ±5 m against a known pair);
    - a bad kind or unknown station gives 400;
    - the 4th report from one device within an hour gives 429;
    - the same device and station twice within 15 min gives 429 on the second;
    - the 21st from one IP gives 429;
    - Turnstile `verify` false gives 403;
  - **merging:** a second device's same report merges (`merged: true`) and the status becomes confirmed;
  - **votes:**
    - 2 cleared votes give cleared;
    - a vote on an unknown id gives 404;
  - **no repo:** gives 503;
  - **cleanNote:** `cleanNote("see http://x.y now")` has no URL; a 200-character note is cut to 140;
  - **privacy:** no stored report contains a raw deviceId, lat or lon (inspect the memoryRepo rows).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Route files are thin: parse JSON, take the IP from `x-forwarded-for`, call the handler. Cleanup requires `Authorization: Bearer ${CRON_SECRET}`.
- [ ] **Step 4: Run all tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: anonymous report API with location, bot and rate checks`.

### Task 5: Live reports in the browser

**Files:**
- Create: `src/lib/reports/client.ts`, `src/components/useReports.ts`
- Modify: `src/app/page.tsx` (no change to static rendering; the client reads the `NEXT_PUBLIC_*` vars)
- Test: `tests/lib/reports/client.test.ts`

**Interfaces:**
- Produces:
  - `type ReportsClient = { available: boolean; list(): Promise<Report[]>; subscribe(onChange: (r: Report) => void): () => void; create(body): Promise<{ ok: boolean; status: number; id?: string }>; vote(id, vote): Promise<{ ok: boolean; status: number }> }`
  - `createReportsClient(env: { url?: string; anonKey?: string } | undefined): ReportsClient`: returns an offline client (`available: false`, empty list, a no-op subscribe) when either value is missing.
  - `rowToReport(row): Report`: snake_case → camelCase, ISO → ms.
  - `useReports(client, deviceId): { reports: Report[]; live: "live" | "polling" | "off" }`. It merges by id, polls every 60 s when the Realtime channel is not `SUBSCRIBED`, and drops reports that are not `isActive` once a minute.

- [ ] **Step 1: Write failing tests:**
  - `createReportsClient(undefined).available === false` and `list()` resolves `[]`;
  - `rowToReport` maps all fields (`station_id` → `stationId`, `last_seen_at` ISO → ms).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with `@supabase/supabase-js`: `channel('reports').on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, …)`. `create` and `vote` POST to the Task 4 routes.
- [ ] **Step 4: Run all tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: live report feed with polling fallback`.

### Task 6: Reports, alerts, saved trips and follow in the UI

**Files:**
- Create: `src/components/ReportSheet.tsx`, `src/components/ReportList.tsx`, `src/components/AlertBanner.tsx`, `src/components/SavedTrips.tsx`
- Modify:
  - `src/components/MapView.tsx`: report badge per station; the worst active kind sets the colour, paler when unconfirmed.
  - `src/components/StationCard.tsx`: Report, Follow, ReportList.
  - `src/components/TripResult.tsx`: notes, the red `blockedFallback` warning, a save star.
  - `src/components/TransitApp.tsx`: `planWithReports`, banner logic, Re-plan, a settings sheet with "Clear my data on this phone".
- Test: `tests/components/ReportSheet.test.tsx`, `tests/components/AlertBanner.test.tsx`, `tests/lib/reports/alerts.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 3 and 5.
- Produces: `alertsFor(reports: Report[], seen: Set<string>, ctx: { tripStations: string[]; tripLines: string[]; following: Saved["following"]; openStation: string | null }, now: number): Report[]`. It returns active, not-yet-seen reports that touch the context. A line-wide report touches by `lineId`.
- **Behaviour:**
  - A "Report what's happening" button sits in the planner panel. On tap it gets the location once and opens the ReportSheet for the nearest station within REPORT_RADIUS_M, or says none is near. This stands in for spec §5's floating button.
  - The ReportSheet asks for `navigator.geolocation.getCurrentPosition` only on Send.
  - Turnstile is rendered only when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set.
  - Error copy by status: 403 too far or bot check, 429 limit, 503 unavailable.
  - The banner uses `aria-live="polite"` and a GSAP slide-in (skipped with reduced motion).
  - Labels: "Rider report" vs "Official · @MyRapidKL" with a link.

- [ ] **Step 1: Write failing tests.**
  - **alerts:**
    - a confirmed report at a trip station appears;
    - the same report in `seen` doesn't;
    - a report at a followed station appears without a trip;
    - an expired one doesn't;
    - a line-wide report on a trip line appears.
  - **ReportSheet** (jsdom, mocked `navigator.geolocation` that errors): shows `t("report.locationDenied")`, and Still there / Cleared still render on the ReportList.
  - **AlertBanner:** renders the station name, the count ("3") and a Re-plan button when `onReplan` is given.
- [ ] **Step 2: Run.** Expected: FAIL (jsdom component tests are verified on the user's `npm test`; the alerts test runs locally).
- [ ] **Step 3: Implement.** Saving a trip also follows its stations and lines (spec §4).
- [ ] **Step 4: Run all local tests and rebuild the preview.** Screenshot a seeded report: the preview fakes a client with one confirmed `closed` at Masjid Jamek. Expected: badge, banner and red or adjusted trip visible, no page errors.
- [ ] **Step 5: Commit** `feat: report, alert, saved trips and follow UI`.

### Task 7: First-timer guide and privacy page

**Files:**
- Create:
  - `src/data/guide.ts`
  - `src/app/guide/page.tsx`
  - `src/components/Guide.tsx`
  - `src/app/privacy/page.tsx`
  - `src/lib/firstLast.ts`
- Modify: `TransitApp.tsx` (a "First time on the train?" link)
- Test: `tests/lib/firstLast.test.ts`, `tests/data/guide.test.ts`

**Interfaces:**
- Produces:
  - `type GuideSection = { id: string; path: "malaysian" | "visitor" | "both"; title: { ms: string; en: string }; body: { ms: string; en: string }[]; sources: string[]; lastChecked: string }`
  - `GUIDE: GuideSection[]`
  - `firstLastTrains(net, day: ServiceDay): { lineId: string; dir: 0 | 1; towards: string; first: number; last: number }[]` (seconds from the first stop)

- [ ] **Step 1: Write failing tests.**
  - **guide:**
    - every section has ≥ 1 `https://` source and `lastChecked` matches `/^\d{4}-\d{2}-\d{2}$/`;
    - every section has the same number of ms and en paragraphs;
    - both paths have sections on paying, passes and the first ride.
  - **firstLast:** KJ MonFri first < 6:30 and last > 23:00, for every line in both directions.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Research and fill the content.** Use WebSearch and WebFetch: myrapid.com.my first, then Bernama, paultan, The Star, NST or FMT. Cover:
  - payment methods (Touch 'n Go card, MyKad TnG, tokens, and contactless bank cards only if confirmed);
  - My50, Rapid Kota, Rapid Kembara, the Rapid monthly pass;
  - concessions (Pelajar, Emas, Mesra);
  - the first ride step by step;
  - tips: peak hours, women-only coaches (only if confirmed), walking links, step-free, first and last trains from `firstLastTrains`;
  - etiquette.

  Then build the page (chooser, sections, "Last checked … · source") and `/privacy` (spec §9) in both languages.
- [ ] **Step 4: Run all tests.** Expected: PASS. Screenshot `/guide` in the preview.
- [ ] **Step 5: Commit** `feat: first-timer guide and privacy page`.

### Task 8: Official @MyRapidKL posts (optional feature)

**Files:**
- Create: `src/server/official.ts`, `src/app/api/official/sync/route.ts`, `.github/workflows/official-sync.yml`
- Test: `tests/server/official.test.ts`

**Interfaces:**
- Consumes: `ReportsRepo` (Task 4), network.
- Produces:
  - `matchPost(text: string, net: Network): { lineId: string | null; stationId: string | null; kind: ReportKind } | null`:
    - matches line names (EN, BM, short codes like "LRT Kelana Jaya" and "KJL") and station display names;
    - the kind comes from keywords: closed (ditutup, tutup, suspended, closed, henti), delayed (lewat, delay, gangguan, disruption, slow), otherwise other;
    - null when no line and no station match.
  - `syncOfficial(ctx: { repo; net; token?: string; fetchFn; sinceId?: string }): Promise<{ added: number; sinceId?: string }>`. It does nothing when there is no token. It reads `GET /2/users/:id/tweets?since_id=` for the @MyRapidKL user id (looked up once via `/2/users/by/username/MyRapidKL`) and stores the last id in a `meta` row (add `meta(key text primary key, value text)` to the migration).
  - **Route** `POST /api/official/sync`: requires `Bearer CRON_SECRET`.
  - **Workflow:** cron `*/5 * * * *`, `curl -X POST` with secrets `SITE_URL`, `CRON_SECRET`.

- [ ] **Step 1: Write failing tests.**
  - "Gangguan perkhidmatan LRT Laluan Kelana Jaya di stesen Masjid Jamek" → `{ lineId: "KJ", stationId: "masjid-jamek", kind: "delayed" }`.
  - "Selamat Hari Raya!" → null.
  - "MRT Kajang Line service suspended" → `{ lineId: "KGL", stationId: null, kind: "closed" }`.
  - `syncOfficial` without a token → `{ added: 0 }` and no fetch call.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: optional official @MyRapidKL posts`.

### Task 9: Docs, final checks, zip

**Files:**
- Modify: `README.md` (features, Supabase setup: run the migration in the SQL editor; the env var table; Turnstile; the optional X key; GitHub Actions secrets; privacy summary)
- Create: `.env.example` (names only, no values)

- [ ] **Step 1:** Update the README and `.env.example`.
- [ ] **Step 2:** Run every local test file, and esbuild-bundle the preview with no errors. Screenshots: desktop trip, mobile with banner, `/guide`.
- [ ] **Step 3:** Run the final whole-branch review (executing-plans) and fix Critical/Important findings test-first.
- [ ] **Step 4:** Commit, then zip excluding `node_modules`, `.next`, `.git`, `.superpowers`, and send with setup steps.
