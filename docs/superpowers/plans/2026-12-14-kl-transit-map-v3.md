# KL Transit Map v3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the v2 web app into an installable, offline-capable app with privacy-first push alerts, strict security headers, visible trust pages, and a private moderation page.

**Architecture:**
- **Pure logic is tested locally:** headers, rounding, push audience, admin auth.
- **Server routes go through a repo interface:** Task 4's v2 `ReportsRepo` gains moderation; a new `PushRepo` holds subscriptions. Each has a `MemoryRepo` for tests and Supabase for production.
- **Sending is injected:** pushes go through a `sendPush` function (`web-push` in production, a fake in tests).
- **Browser side:** a hand-written `public/sw.js` handles offline caching, push and notification clicks.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, GSAP, Supabase, `web-push` 3, Cloudflare Turnstile, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-kl-transit-map-v3-web-app-design.md`

## Global Constraints

- **Third-party scripts:** none besides Cloudflare Turnstile. Third-party connections go only to Supabase (https + wss) and Turnstile.
- **Browser permissions:** only location (on report Send) and notifications (on "Turn on alerts"). Permissions-Policy is exactly `camera=(), microphone=(), usb=(), bluetooth=(), payment=(), serial=(), hid=(), display-capture=(), geolocation=(self)`.
- **Never stored or logged:** coordinates, device model or user-agent, raw IP. Coordinates are rounded to 3 decimals on the phone before sending.
- **Push record:** endpoint, keys, stations, lines, quiet hours, language, created_at, last_seen_at. Deleted when alerts are turned off, on a 404 or 410 from the push service, and after 30 days without `last_seen_at` updates.
- **Push limits:** one push per report per subscription, sent only when the report first becomes confirmed. At most 6 per subscription per hour. Default quiet hours 23:00–06:00 KL time. TTL 30 min.
- **Admin:** cookie valid 12 h, HttpOnly, Secure, SameSite=Strict, signed with HMAC-SHA256. The key is `sha256(ADMIN_PASSWORD + HASH_SALT)`. At most 5 login attempts per IP hash per 15 min.
- **Copy:** every new UI string is in both `en` and `ms` (the parity test stays green).
- **Degrading gracefully:** the app builds and runs with none of `VAPID_*`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_REPO_URL` or `SECURITY_CONTACT` set. The features that need them say they're unavailable.
- **Migration:** a new file `supabase/migrations/0002_push_admin.sql`, with explicit grants like `0001`.

## Review Focus

1. **iPhone Safari not installed:** the Alerts screen shows the install guide, never a broken switch. Test in Task 5 (`alertsMode("ios-safari")` → `"install-first"`).
2. **Quiet hours crossing midnight** (23:00–06:00): a 02:00 report sends nothing, an 07:00 report sends. Test in Task 3.
3. **A vote after an admin Hide** must not un-hide the report. Test in Task 2.
4. **A push endpoint that 410s mid-send:** it is deleted, and the other subscribers still receive the push. Test in Task 3.
5. **Hostile note text** (`<img onerror>`, `javascript:` links) shows as literal text in the list, banner, admin table and notification. Test in Task 1 (source scan) and Task 3 (notification payload is plain text).

---

### Task 1: Security headers, CSP nonce, location rounding

**Files:**
- Create: `src/server/securityHeaders.ts`, `src/middleware.ts`, `src/app/.well-known/security.txt/route.ts`
- Modify: `src/components/ReportSheet.tsx`, `src/components/TransitApp.tsx` (round coordinates), `src/lib/geo.ts`
- Test: `tests/server/securityHeaders.test.ts`, `tests/lib/geo.test.ts`, `tests/security/noRawHtml.test.ts`

**Interfaces:**
- Produces:
  - `securityHeaders(opts: { nonce: string; supabaseUrl?: string; dev: boolean }): Record<string, string>`
  - `roundCoord(n: number): number` (3 decimals) in `src/lib/geo.ts`

- [ ] **Step 1: Write failing tests.**
  - **CSP:**
    - `script-src` contains `'nonce-abc'`, `'strict-dynamic'` and `https://challenges.cloudflare.com`, and no `'unsafe-inline'` when not dev;
    - `connect-src` contains the Supabase URL and its `wss://` form;
    - `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'self'`;
    - `frame-src https://challenges.cloudflare.com`.
  - **Other headers:**
    - the Permissions-Policy string equals the Global Constraints value;
    - `Strict-Transport-Security` = `max-age=63072000; includeSubDomains`;
    - `Referrer-Policy` = `no-referrer`;
    - `X-Content-Type-Options` = `nosniff`;
    - `Cross-Origin-Opener-Policy` = `same-origin`.
  - **Rounding:** `roundCoord(3.149876)` = `3.15`, `roundCoord(101.69549)` = `101.695`.
  - **No raw HTML:** scan `src/**/*.tsx`. Zero matches for `dangerouslySetInnerHTML`, except the single allowed nonce `<script>` in `layout.tsx` if one is needed.
- [ ] **Step 2: Run them.** `/home/claude/kl-preview/all.sh`. Expected: the new files FAIL.
- [ ] **Step 3: Implement.**
  - **`middleware.ts`:** makes a random base64 nonce per request, sets the headers, and passes the nonce in the `x-nonce` request header for Next to apply to its scripts. Matcher: all paths except `_next/static`, `_next/image`, `icons/`, `sw.js` and `manifest.webmanifest`.
  - **security.txt route:** returns `Contact:` from `SECURITY_CONTACT` (or the repo's `/issues` URL), `Expires:` one year ahead, and `Preferred-Languages: en, ms`.
  - **Rounding:** ReportSheet and reportNearest send `roundCoord(lat)` and `roundCoord(lon)`.
- [ ] **Step 4: Run all tests.** Expected: PASS. Preview build: no page errors.
- [ ] **Step 5: Commit** `feat: strict security headers with CSP nonce, rounded report locations`.

### Task 2: Moderation

**Files:**
- Create:
  - `src/server/adminAuth.ts`
  - `src/server/adminHandlers.ts`
  - `src/app/api/admin/{login,logout,reports,act}/route.ts`
  - `src/app/admin/page.tsx`
  - `src/components/AdminPanel.tsx`
  - `supabase/migrations/0002_push_admin.sql` (admin parts; Task 3 adds push)
- Modify: `src/lib/reports/status.ts`, `src/server/{repo,memoryRepo,supabaseRepo,handlers}.ts`
- Test: `tests/server/adminAuth.test.ts`, `tests/server/adminHandlers.test.ts`, `tests/lib/reports/status.test.ts`

**Interfaces:**
- **Report:** gains `moderated: boolean`. `computeStatus` input gains `moderated?: boolean`, which returns `hidden` first.
- **ReportsRepo** gains:
  - `listForAdmin(sinceMs): Promise<(Report & { networkCount: number })[]>`: networkCount = reports in 24 h whose reporter's ip_hash matches this one's;
  - `moderate(id, action: "hide" | "unhide" | "delete"): Promise<void>` (hide sets `moderated = true`, status hidden, note null);
  - `hideNetworkOf(id): Promise<number>`;
  - `countLoginFailures(ipHash, sinceMs): Promise<number>`, `logLoginFailure(ipHash, at): Promise<void>`.
- **adminAuth:**
  - `checkPassword(given: string): boolean` (timingSafeEqual on sha256 of both; false if `ADMIN_PASSWORD` unset or shorter than 12);
  - `signSession(now: number): string`, `verifySession(cookie: string | undefined, now: number): boolean`;
  - `SESSION_COOKIE = "klt_admin"`.
- **adminHandlers:**
  - `handleLogin(body, ctx)` → 200 + `setCookie`, 401, 429 or 503;
  - `handleAdminList(cookie, ctx)`;
  - `handleAdminAct(cookie, body: { id; action: "hide" | "unhide" | "delete" | "hideNetwork"; confirmCount?: number }, ctx)`. `hideNetwork` requires `confirmCount` equal to the current networkCount, otherwise 409 with `{ count }`.

- [ ] **Step 1: Write failing tests.**
  - **Login:**
    - `checkPassword` true for the exact password and false otherwise;
    - false when the env password is unset or shorter than 12;
    - a session expires after 12 h (`verifySession(signSession(t), t + 12*3600e3 + 1)` → false);
    - a tampered cookie → false;
    - a changed `ADMIN_PASSWORD` invalidates old cookies;
    - the 6th failed login from one IP within 15 min → 429.
  - **Admin routes:**
    - list/act without a cookie → 401;
    - hide → the report is hidden with its note null, and a later `handleVote(still)` leaves it hidden (Review Focus 3);
    - unhide → status recomputed and `moderated` false;
    - delete → `getReport` is null;
    - `hideNetwork` with a wrong `confirmCount` → 409 `{count: n}`, with the right one → hides n.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Migration 0002 (admin part):**
    - `alter table reports add column moderated boolean not null default false`;
    - `create table admin_attempts(ip_hash text, at timestamptz)` with RLS on and no policies;
    - grants to service_role.
  - **Admin page** (`noindex` via metadata `robots: { index: false }`): a password form, then a table with Hide/Unhide/Delete/Hide-network. It confirms with the count from the 409.
- [ ] **Step 4: Run all tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: private moderation with sticky hides`.

### Task 3: Push alerts (server)

**Files:**
- Create:
  - `src/server/push.ts`
  - `src/server/pushRepo.ts` (interface + `MemoryPushRepo`)
  - `src/server/supabasePushRepo.ts`
  - `src/app/api/push/{subscribe,unsubscribe}/route.ts`
- Modify:
  - `src/server/handlers.ts`: after recompute, when the status becomes `confirmed` and `pushed_at` is null, call `notify`;
  - `src/server/official.ts`: notify on insert;
  - `src/app/api/cron/cleanup/route.ts`: delete stale subscriptions;
  - `supabase/migrations/0002_push_admin.sql`: `push_subscriptions` and `reports.pushed_at`;
  - `package.json`: `web-push@^3.6`, `@types/web-push`.
- Test: `tests/server/push.test.ts`

**Interfaces:**
- `type PushSub = { endpoint: string; p256dh: string; auth: string; stations: string[]; lines: string[]; quiet: { from: number; to: number } | null /* minutes of day */; lang: "ms" | "en"; createdAt: number; lastSeenAt: number; sentTimes: number[] }`
- **PushRepo:**
  - `upsert(s: Omit<PushSub, "createdAt" | "sentTimes">, now)`
  - `remove(endpoint)`
  - `forTopics(stationId: string | null, lineId: string | null): Promise<PushSub[]>`
  - `recordSent(endpoint, at)`
  - `deleteStale(beforeMs): Promise<number>`
- `inQuiet(quiet, klMinutes: number): boolean` (handles `from > to` across midnight)
- `audience(subs: PushSub[], r: Report, now: number): PushSub[]`: excludes quiet hours and subs with 6 or more sends in the past hour.
- `pushPayload(r: Report, stationName: string, lang): { title: string; body: string; url: string }`: plain text; `url` = `/?station=<id>`, or `/?line=<id>` for line-wide reports.
- `notify(r: Report, ctx: { pushRepo; net; send: SendFn; now }): Promise<{ sent: number; removed: number }>`
  - `SendFn = (sub: PushSub, payload: string) => Promise<{ statusCode: number }>`
  - On 404/410 → `remove`. Other errors are counted and skipped.
- **Handlers:**
  - `handleSubscribe(body, ctx)`: Turnstile, 10 per IP hash per hour, validates an https endpoint and ≤ 50 stations/lines, upserts. A daily re-sync calls the same endpoint.
  - `handleUnsubscribe(body, ctx)`.
- `getSender(): SendFn | null` uses `web-push` with `VAPID_*`; null when unset (then `notify` is skipped).

- [ ] **Step 1: Write failing tests.**
  - **inQuiet:** `inQuiet({from:1380,to:360}, 120)` true, `(…, 420)` false, `inQuiet(null, 120)` false.
  - **audience:**
    - by followed station, and by followed line;
    - quiet-hours exclusion;
    - the 7th send in an hour is excluded.
  - **notify:**
    - 3 subscribers, one 410s → `sent: 2, removed: 1`, and that endpoint is gone (Review Focus 4);
    - a report already pushed is not pushed again: vote twice after confirmation, the fake sender is called once per sub.
  - **pushPayload:** a note `<img src=x onerror=alert(1)>` is not in the payload at all (the payload carries only kind, station and count).
  - **subscribe:**
    - a non-https endpoint → 400;
    - the 11th per IP per hour → 429;
    - a failed Turnstile check → 403;
    - unsubscribe removes the record.
  - **cleanup:** subs with `lastSeenAt` older than 30 days are removed.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Store `sentTimes` as a jsonb array, capped to the last hour on write.
- [ ] **Step 4: Run all tests.** Expected: PASS. esbuild bundle-check the new routes.
- [ ] **Step 5: Commit** `feat: privacy-first web push alerts`.

### Task 4: Installable app and offline

**Files:**
- Create:
  - `src/app/manifest.ts`
  - `public/sw.js`
  - `public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon}.png` (generated with cairo from an original rail-dot mark; script in `scripts/make-icons.py`)
  - `src/lib/install.ts`
  - `src/components/InstallHint.tsx`
- Modify: `src/app/layout.tsx` (themeColor, apple-touch-icon, `appleWebApp`), `src/components/TransitApp.tsx` (register the SW, `?station=` / `?line=` deep links, fragment import)
- Test: `tests/lib/install.test.ts`, `tests/app/manifest.test.ts`

**Interfaces:**
- `platformOf(ua: string, standalone: boolean): "ios-safari" | "ios-app" | "android" | "other"`
- `encodeHandover(s: Pick<Saved, "savedTrips" | "following" | "lang">): string` (a base64url JSON fragment `#import=…`)
- `decodeHandover(hash: string): Partial<Saved> | null`: validates shapes; at most 20 trips and 100 follows.
- `mergeHandover(cur: Saved, inc: Partial<Saved>): Saved`: union of follows, trips de-duplicated.

- [ ] **Step 1: Write failing tests.**
  - **Manifest:** `display` = `standalone`, `start_url` = `/`, icons include 192, 512 and a maskable entry.
  - **platformOf:**
    - an iPhone Safari UA, not standalone → `ios-safari`;
    - an iPhone UA, standalone → `ios-app`;
    - an Android Chrome UA → `android`.
  - **Handover:**
    - encode/decode round-trips;
    - a garbage fragment → null;
    - 25 trips → capped at 20;
    - merge keeps existing follows and adds new ones without duplicates.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`sw.js`:**
    - `install`: precache `/`, `/guide`, `/privacy`, `/terms`, the manifest and the icons;
    - `fetch`: same-origin GET only. Navigation is network-first with a cache fallback; static assets are stale-while-revalidate. `/api/*` and cross-origin requests are never touched;
    - `push`: `showNotification(title, { body, data: { url }, icon, badge })`;
    - `notificationclick`: focus or open `url`.
  - **When offline,** the reports area shows `t("reports.offline")` ("Offline: reports will load when you're back online"), based on `navigator.onLine` and the online/offline events.
  - **InstallHint:**
    - Android: an `beforeinstallprompt` button;
    - iOS Safari: steps with the Share icon, a "Bring my saved trips and stations" button that copies or opens the `#import=` link, and a dismissed flag saved in the store.
- [ ] **Step 4: Run all tests.** Expected: PASS. In the preview: the SW registers, and after `context.set_offline(True)` a reload still shows the map.
- [ ] **Step 5: Commit** `feat: installable app with offline map and saved-data handover`.

### Task 5: Alerts screen (client)

**Files:**
- Create: `src/lib/push/client.ts`, `src/components/AlertsSheet.tsx`
- Modify: `src/lib/store.ts` (`alerts: { on: boolean; quiet: {from;to} | null; lastSync: number } | null`), `src/components/TransitApp.tsx` (top-bar 🔔 button, daily re-sync, follow changes re-sync), `src/i18n/{en,ms}.ts`
- Test: `tests/lib/push/client.test.ts`

**Interfaces:**
- `alertsMode(p: ReturnType<typeof platformOf>, supported: boolean, vapid: boolean): "install-first" | "ready" | "unsupported" | "unavailable"`
- `needsResync(lastSync: number, now: number): boolean` (more than 24 h)
- `turnOnAlerts(deps): Promise<"on" | "denied" | "failed">`: requests permission only here, subscribes the SW with the VAPID key, and posts to `/api/push/subscribe` with a Turnstile token.
- `turnOffAlerts(deps)`: unsubscribes the SW and posts to unsubscribe.

- [ ] **Step 1: Write failing tests:**
  - `alertsMode("ios-safari", true, true)` → `install-first`;
  - `("ios-app", true, true)` → `ready`;
  - `("android", false, true)` → `unsupported`;
  - `("android", true, false)` → `unavailable`;
  - `needsResync` false at 23 h, true at 25 h;
  - the v1 store data without `alerts` still loads (`alerts` null).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the AlertsSheet:
  - the on/off switch;
  - followed stations and lines with remove buttons;
  - quiet hours (two time inputs, default 23:00–06:00);
  - the "alerts expired after 30 days" message when the server returns 404 on re-sync.
- [ ] **Step 4: Run all tests and screenshot** the sheet in the preview. Expected: PASS.
- [ ] **Step 5: Commit** `feat: alerts screen with quiet hours`.

### Task 6: Trust pages and labels

**Files:**
- Create: `src/components/CanDo.tsx` (the "What this app can and can't do" panel), `src/app/terms/page.tsx`, `src/components/Terms.tsx`
- Modify:
  - `src/components/Privacy.tsx` (push section, rounding, daily re-sync wording);
  - `src/components/ReportList.tsx`, `AlertBanner.tsx` ("Rider report: may be wrong");
  - `src/components/TripResult.tsx` + `TransitApp.tsx` ("Plan without reports" link when notes changed the route);
  - the footer: Privacy · Terms · What this app can do · Code · Report a problem, using `NEXT_PUBLIC_REPO_URL`;
  - `src/i18n/{en,ms}.ts`.
- Test: `tests/i18n/parity.test.ts` (existing), `tests/components/CanDo.test.tsx` (jsdom: lists location, notifications, and "no access to photos, camera, microphone, contacts, passwords")

- [ ] **Step 1: Write the failing CanDo component test.**
- [ ] **Step 2: Run.** Expected: FAIL (verified on the user's machine; parity runs locally).
- [ ] **Step 3: Implement.** The copy follows spec §Trust 1 and §Other trust pages exactly, in both languages.
- [ ] **Step 4: Run all tests and screenshot** the panel and /terms. Expected: PASS.
- [ ] **Step 5: Commit** `feat: trust panel, terms, honest labels`.

### Task 7: Supply chain, docs, final checks

**Files:**
- Create: `.github/dependabot.yml` (npm + github-actions, weekly), `.github/workflows/codeql.yml`, `.github/workflows/ci.yml` (`npm ci`, `npm test`, `npm run typecheck`, `npm audit --omit=dev --audit-level=high`)
- Modify: `README.md` (VAPID key generation with `npx web-push generate-vapid-keys`, `ADMIN_PASSWORD`, the 0002 migration, making the repo public, the security section), `.env.example`

- [ ] **Step 1:** Write the workflows and docs.
- [ ] **Step 2:** Run all local tests and the preview build. Screenshots: install hint (iPhone viewport), Alerts sheet, admin page, the offline map.
- [ ] **Step 3:** Run the final whole-branch review and fix Critical/Important findings test-first.
- [ ] **Step 4:** Commit, zip, and send with setup steps.
