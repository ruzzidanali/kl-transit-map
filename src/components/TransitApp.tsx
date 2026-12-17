"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Layout } from "@/data/layout";
import { I18nProvider, pickLang, translate, type Lang } from "@/i18n";
import { clearSaved, loadSaved, saveSaved, type Saved } from "@/lib/store";
import { nearestStation, roundCoord } from "@/lib/geo";
import { decodeHandover, mergeHandover, platformOf } from "@/lib/install";
import { alertsMode, needsResync, pushSupported, syncAlerts, turnOffAlerts, turnOnAlerts, type AlertsMode } from "@/lib/push/client";
import { alertsFor, liveBanners } from "@/lib/reports/alerts";
import { pruneVotes, rememberVote, voteErrorKey, waitForToken, type VoteChoice } from "@/lib/reports/votes";
import type { DictKey } from "@/i18n/en";
import { createReportsClient } from "@/lib/reports/client";
import { effectsFrom } from "@/lib/reports/effects";
import { REPORT_RADIUS_M } from "@/lib/reports/rules";
import type { Report, ReportKind } from "@/lib/reports/status";
import { AlertBanner } from "./AlertBanner";
import { AlertsSheet } from "./AlertsSheet";
import { InstallHint } from "./InstallHint";
import { SEVERITY } from "./reportStyle";
import { SavedTrips } from "./SavedTrips";
import { Turnstile, type TurnstileHandle } from "./Turnstile";
import { useReports } from "./useReports";
import { boxAround, fmtClock, mapGeometry, routePieces } from "@/lib/drawing";
import { klSeconds, type Network } from "@/lib/network";
import { planArriveBy } from "@/lib/arriveBy";
import { planWithReports, tripNotes, type Trip, type TripNote } from "@/lib/route";
import { trainsAt } from "@/lib/trains";
import { LinePicker } from "./LinePicker";
import { MapView, type MapHandle } from "./MapView";
import { StationCard } from "./StationCard";
import { StationSearch } from "./StationSearch";
import { TripResult } from "./TripResult";
import { NearbySheet } from "./NearbySheet";
import { RideWithMe } from "./RideWithMe";
import { FirstTimeCard } from "./FirstTimeCard";
import { planFromHere } from "@/lib/fromHere";
import { locate } from "@/lib/locate";
import { unlockAudio } from "@/lib/chime";
import type { StartWalk } from "@/lib/guide/steps";

type Props = { network: Network; layout: Layout; source: "live" | "bundled" };
/** Public code repository (set NEXT_PUBLIC_REPO_URL); only https links are shown. */
const REPO = /^https:\/\//.test(process.env.NEXT_PUBLIC_REPO_URL ?? "") ? process.env.NEXT_PUBLIC_REPO_URL! : "";
/** A trip, plus the arrive-by answer when that mode was used (leaveAt null = nothing arrives in time). */
/** `ref`: the date the trip was planned for (its start time is seconds on that KL day). */
type PlannedTrip = Trip & { arriveBy?: { leaveAt: number | null; target: number }; notes?: TripNote[]; blocked?: boolean; changed?: boolean; startWalk?: StartWalk; ref?: Date };
const SPEEDS = [1, 10, 60] as const;

/** A Date for today (KL time) at the given "HH:MM". */
function todayAt(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const now = new Date();
  const diff = h * 3600 + m * 60 - klSeconds(now);
  return new Date(now.getTime() + diff * 1000);
}

export function TransitApp({ network: net, layout, source }: Props) {
  const geo = useMemo(() => mapGeometry(net, layout), [net, layout]);
  const map = useRef<MapHandle>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [leaveAt, setLeaveAt] = useState<string>(""); // "" = now
  const [mode, setMode] = useState<"now" | "at" | "by">("now");
  const [selected, setSelected] = useState<string | null>(null);
  const [isolated, setIsolated] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [lang, setLang] = useState<Lang>("en");
  // The phone-only store. Read once on the client; written whenever it changes.
  const [saved, setSaved] = useState<Saved | null>(null);
  const update = useCallback((fn: (s: Saved) => Saved) => {
    setSaved((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      saveSaved(next);
      return next;
    });
  }, []);
  // Live reports. The planner uses a snapshot that only refreshes on "Re-plan" or a new trip, so routes don't jump.
  const client = useMemo(() => createReportsClient({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY }), []);
  const { reports, live } = useReports(client);
  const [planReports, setPlanReports] = useState<Report[]>([]);
  const [ignoreReports, setIgnoreReports] = useState(false);
  const [reportingAt, setReportingAt] = useState<string | null>(null);
  const [nearMsg, setNearMsg] = useState<DictKey | null>(null);
  // "From: my location": the rider's position, in memory only (never sent or stored).
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [nearbyOpen, setNearbyOpen] = useState(false);
  // Ride with me follows a frozen copy of the trip: the planner re-plans every minute in "leave now" mode.
  const [guide, setGuide] = useState<{ trip: PlannedTrip; to: string; startAt: Date } | null>(null);
  const [offline, setOffline] = useState(false);
  // Push alerts.
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [aMode, setAMode] = useState<AlertsMode>("unavailable");
  const [aBusy, setABusy] = useState(false);
  const [aMsg, setAMsg] = useState<DictKey | null>(null);
  const [iosApp, setIosApp] = useState(false);
  const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    const p = platformOf(navigator.userAgent, standalone);
    setIosApp(p === "ios-app");
    setAMode(alertsMode(p, pushSupported(), !!VAPID));
  }, [VAPID]);
  useEffect(() => {
    const on = () => setOffline(!navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  const [banners, setBanners] = useState<Report[]>([]);
  const seen = useRef(new Set<string>());
  // One bot-check token for votes, reset after every use (tokens work once).
  const [voteToken, setVoteToken] = useState<string | undefined>();
  const voteBot = useRef<TurnstileHandle>(null);
  const voteTokenRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    voteTokenRef.current = voteToken;
  }, [voteToken]);
  // Waits briefly for the bot check (it needs a moment after the app opens), remembers a vote that went through
  // on this phone, and returns why one didn't (null = counted).
  const castVote = useCallback(
    async (id: string, v: VoteChoice): Promise<DictKey | null> => {
      if (!saved) return "vote.failed";
      const token = await waitForToken(() => voteTokenRef.current);
      const res = await client.vote(id, saved.deviceId, v, token);
      voteTokenRef.current = undefined;
      setVoteToken(undefined);
      voteBot.current?.reset();
      if (!res.ok) return voteErrorKey(res);
      update((s) => ({ ...s, votes: rememberVote(pruneVotes(s.votes, Date.now()), id, v, Date.now()) }));
      return null;
    },
    [client, saved, update],
  );
  // The first batch of reports also goes to the planner (a shared link with a closure shows its warning at once).
  const gotFirst = useRef(false);
  useEffect(() => {
    if (gotFirst.current || !reports.length) return;
    gotFirst.current = true;
    setPlanReports(reports);
  }, [reports]);
  const t = useCallback((key: DictKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [clock, setClock] = useState("");

  // Simulated clock: real time, optionally sped up from the moment the speed changed.
  const sim = useRef({ realStart: Date.now(), simStart: Date.now(), speed: 1 });
  const now = useCallback(() => new Date(sim.current.simStart + (Date.now() - sim.current.realStart) * sim.current.speed), []);
  useEffect(() => {
    const t = now().getTime();
    sim.current = { realStart: Date.now(), simStart: t, speed };
  }, [speed, now]);
  useEffect(() => {
    const tick = () => setClock(fmtClock(klSeconds(now())));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [now]);

  // Trains are recomputed at most ~20 times a second; the map draws them every frame.
  const cache = useRef<{ at: number; list: ReturnType<typeof trainsAt> }>({ at: 0, list: [] });
  const trains = useCallback(() => {
    const real = performance.now();
    if (real - cache.current.at > 50) cache.current = { at: real, list: trainsAt(net, now()) };
    return cache.current.list;
  }, [net, now]);

  // Preferences and the shared URL, read once on the client. Nothing is written back until then.
  const read = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    let s = loadSaved();
    // Saved trips carried over from Safari into the installed iPhone app (link #fragment; never sent to a server).
    const handover = decodeHandover(window.location.hash);
    if (handover) {
      s = mergeHandover(s, handover);
      saveSaved(s);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setSaved(s);
    setLang(pickLang(s.lang, navigator.language || "en"));
    setTheme(s.theme ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    const q = new URLSearchParams(window.location.search);
    const ok = (id: string | null) => (id && net.stations.some((s) => s.id === id) ? id : null);
    setFrom(ok(q.get("from")));
    setTo(ok(q.get("to")));
    // Deep links from push notifications: open that station's card, or show that line.
    const st = ok(q.get("station"));
    if (st) setSelected(st);
    const ln = q.get("line");
    if (ln && net.lines.some((l) => l.id === ln)) setIsolated(ln);
    const at = q.get("at");
    const by = q.get("by");
    if (at && /^\d{2}:\d{2}$/.test(at)) {
      setLeaveAt(at);
      setMode("at");
    } else if (by && /^\d{2}:\d{2}$/.test(by)) {
      setLeaveAt(by);
      setMode("by");
    }
    setHydrated(true);
  }, [net]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Keep the URL shareable.
  useEffect(() => {
    if (!hydrated) return;
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    if (mode !== "now" && leaveAt) q.set(mode, leaveAt);
    const s = q.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [from, to, leaveAt, mode, hydrated]);

  // Plan when both ends are set. Re-plan every minute when leaving "now".
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    if (mode !== "now") return;
    const t = setInterval(() => setMinute((m) => m + 1), 60000 / speed);
    return () => clearInterval(t);
  }, [mode, speed]);
  useEffect(() => {
    setPlanReports(reports);
    // A new pair of stations takes the latest reports; later ones wait for Re-plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);
  const trip = useMemo((): PlannedTrip | null | undefined => {
    if (here && to) {
      // From my location: try the 3 nearest stations (each after the walk there) and keep the earliest arrival.
      const used = ignoreReports ? [] : planReports;
      const when = mode === "at" && leaveAt ? todayAt(leaveAt) : now();
      const res = planFromHere(net, here, to, when, (n, f, t_, w) => planWithReports(n, f, t_, w, used, now()).trip);
      if (!res) return null;
      return Object.assign(res.trip, { notes: tripNotes(res.trip, planReports, now()), changed: !ignoreReports && effectsFrom(planReports, now()).length > 0, startWalk: res.start, ref: when });
    }
    if (!from || !to) return undefined;
    if (mode === "by" && leaveAt) {
      // "Arrive by 00:20" asked in the evening means tonight, i.e. tomorrow's date.
      let target = todayAt(leaveAt);
      if (target.getTime() < now().getTime() - 60_000) target = new Date(target.getTime() + 86_400_000);
      const used = ignoreReports ? [] : planReports;
      const res = planArriveBy(net, from, to, target, effectsFrom(used, now()));
      const found = "leaveAt" in res ? res.trip : res.earliest;
      if (!found) return null;
      return Object.assign(found, {
        arriveBy: { leaveAt: "leaveAt" in res ? klSeconds(res.leaveAt) : null, target: klSeconds(target) },
        notes: tripNotes(found, planReports, now()),
        changed: !ignoreReports && effectsFrom(planReports, now()).length > 0,
        blocked: res.blockedFallback,
        ref: target,
      });
    }
    const used = ignoreReports ? [] : planReports;
    const when = mode === "at" && leaveAt ? todayAt(leaveAt) : now();
    const res = planWithReports(net, from, to, when, used, now());
    // Notes always show what riders report, even when the plan ignores them.
    const notes = ignoreReports && res.trip ? tripNotes(res.trip, planReports, now()) : res.notes;
    return res.trip ? Object.assign(res.trip, { notes, blocked: res.blockedFallback, changed: !ignoreReports && effectsFrom(planReports, now()).length > 0, ref: when }) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net, from, to, here, leaveAt, mode, minute, planReports, ignoreReports]);

  // New reports touching this trip or anything followed become banners (each once).
  useEffect(() => {
    if (!saved) return;
    const fresh = alertsFor(
      reports,
      seen.current,
      { tripStations: trip ? [...new Set(trip.legs.flatMap((l) => l.stations))] : [], tripLines: trip ? trip.legs.map((l) => l.lineId) : [], following: saved.following, openStation: selected },
      Date.now(),
    );
    if (!fresh.length) return;
    fresh.forEach((r) => seen.current.add(r.id));
    setBanners((b) => [...b, ...fresh].slice(-3));
  }, [reports, trip, saved, selected]);

  // A banner leaves by itself when its report is cleared, hidden or expires (and shows fresh counts until then).
  const shownBanners = useMemo(() => liveBanners(banners, reports), [banners, reports]);

  const badges = useMemo(() => {
    const out: Record<string, { kind: ReportKind; confirmed: boolean }> = {};
    for (const r of reports) {
      if (!r.stationId || r.kind === "normal") continue;
      const cur = out[r.stationId];
      if (!cur || SEVERITY.indexOf(r.kind) < SEVERITY.indexOf(cur.kind)) out[r.stationId] = { kind: r.kind, confirmed: r.status === "confirmed" };
    }
    return out;
  }, [reports]);

  const placeOf = (r: Report) => (r.stationId ? net.stations.find((x) => x.id === r.stationId)?.name ?? r.stationId : t(`line.${r.lineId}` as DictKey));
  const isSaved = !!(saved && from && to && saved.savedTrips.some((x) => x.from === from && x.to === to));
  const saveTrip = () => {
    if (!from || !to || !trip) return;
    update((s) => ({
      ...s,
      savedTrips: [...s.savedTrips.filter((x) => !(x.from === from && x.to === to)), { label: "", from, to }].slice(-8),
      // Saving a trip also follows its stations and lines (spec §4).
      following: {
        stations: [...new Set([...s.following.stations, ...trip.legs.flatMap((l) => l.stations)])],
        lines: [...new Set([...s.following.lines, ...trip.legs.map((l) => l.lineId)])],
      },
    }));
  };
  const toggleFollowStation = (id: string) =>
    update((s) => ({ ...s, following: { ...s.following, stations: s.following.stations.includes(id) ? s.following.stations.filter((x) => x !== id) : [...s.following.stations, id] } }));
  const toggleFollowLine = (id: string) =>
    update((s) => ({ ...s, following: { ...s.following, lines: s.following.lines.includes(id) ? s.following.lines.filter((x) => x !== id) : [...s.following.lines, id] } }));
  const topics = (s: Saved) => ({ stations: s.following.stations, lines: s.following.lines, quiet: s.alerts?.quiet ?? null, lang });
  const markExpired = () => {
    update((s) => ({ ...s, alerts: s.alerts ? { ...s.alerts, on: false } : null }));
    setAMsg("alerts.expired");
  };
  const alertsOn = async () => {
    if (!saved) return;
    setABusy(true);
    setAMsg(null);
    const res = await turnOnAlerts(VAPID, topics(saved), voteToken);
    voteBot.current?.reset();
    setABusy(false);
    if (res === "on") update((s) => ({ ...s, alerts: { on: true, quiet: s.alerts?.quiet ?? { from: 23 * 60, to: 6 * 60 }, lastSync: Date.now() } }));
    else setAMsg(res === "denied" ? "alerts.denied" : "alerts.failed");
  };
  const alertsOff = async () => {
    setABusy(true);
    await turnOffAlerts();
    setABusy(false);
    update((s) => ({ ...s, alerts: s.alerts ? { ...s.alerts, on: false } : null }));
  };
  // Follows or quiet hours changed while alerts are on: tell the server (no new data, just the new topics).
  const topicKey = saved ? JSON.stringify(topics(saved)) : "";
  const lastTopicKey = useRef<string | null>(null);
  useEffect(() => {
    if (!saved?.alerts?.on || aMode !== "ready") return;
    const first = lastTopicKey.current === null;
    lastTopicKey.current = topicKey;
    // The first run is the daily re-sync (at most once a day); later runs are real changes.
    if (first && !needsResync(saved.alerts.lastSync, Date.now())) return;
    void syncAlerts(topics(saved), first).then((r) => {
      if (r === "expired") markExpired();
      else if (r === "ok") update((s) => ({ ...s, alerts: s.alerts ? { ...s.alerts, lastSync: Date.now() } : null }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicKey, aMode, saved?.alerts?.on]);

  const reportNearest = () => {
    if (!navigator.geolocation) return setNearMsg("report.locationDenied");
    setNearMsg("report.locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Same rounding as the report itself, so "nearest" matches what the server will check.
        const st = nearestStation(net.stations, { lat: roundCoord(pos.coords.latitude), lon: roundCoord(pos.coords.longitude) }, REPORT_RADIUS_M);
        if (!st) return setNearMsg("report.noneNear");
        setNearMsg(null);
        setReportingAt(st.id);
        setSelected(st.id);
      },
      () => setNearMsg("report.locationDenied"),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  const routeKey = trip ? trip.legs.map((l) => `${l.lineId}${l.dir}:${l.stations.join(",")}`).join("|") + "/" + trip.walks.map((w) => `${w.from}>${w.to}`).join(",") : "";
  const route = useMemo(
    () => (trip ? routePieces(geo, net, trip) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey, geo, net],
  );
  const routeStations = useMemo(() => new Set(trip ? [...trip.legs.flatMap((l) => l.stations), ...trip.walks.flatMap((w) => [w.from, w.to])] : []), [trip]);


  // Fit the map to a new route.
  useEffect(() => {
    if (!route?.length) return;
    map.current?.fit(boxAround(route.flatMap((r) => r.pts)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const onStation = useCallback((id: string) => {
    setNearbyOpen(false);
    setSelected(id);
  }, []);
  const swap = () => {
    setHere(null);
    setFrom(to);
    setTo(from);
  };
  const fromRef = useRef(from);
  useEffect(() => {
    fromRef.current = from;
  }, [from]);
  const fromMyLocation = async () => {
    const before = fromRef.current;
    setLocating(true);
    setNearMsg("near.locating");
    const r = await locate();
    setLocating(false);
    if (typeof r === "string") return setNearMsg(r === "denied" ? "near.denied" : "near.unavailable");
    setNearMsg(null);
    // The rider picked a station by hand while we were locating: theirs wins.
    if (fromRef.current !== before) return;
    setFrom(null);
    setHere(r);
  };
  const openGuide = () => {
    if (!trip || !to) return;
    unlockAudio(); // inside the tap, so iPhone allows the chime later
    const ref = trip.ref ?? now();
    const startAt = new Date(ref.getTime() + (trip.start - klSeconds(ref)) * 1000);
    setGuide({ trip, to, startAt });
  };
  const reset = () => {
    setHere(null);
    setFrom(null);
    setTo(null);
    setSelected(null);
    map.current?.fit(geo.bounds);
  };

  return (
    <I18nProvider lang={lang}>
    <main className="fixed inset-0 overflow-hidden">
      <MapView
        ref={map}
        net={net}
        layout={layout}
        geo={geo}
        route={route}
        routeStations={routeStations}
        isolated={isolated}
        selected={selected ?? null}
        reducedMotion={reducedMotion}
        trains={trains}
        onStation={onStation}
        badges={badges}
      />

      {/* The bot check for votes and alerts stays mounted whatever the panel shows (station card, alerts…). */}
      {client.available && (
        <div className="pointer-events-auto absolute bottom-3 right-3 z-30">
          <Turnstile ref={voteBot} onToken={setVoteToken} />
        </div>
      )}

      {/* Alerts: new reports on your trip or what you follow. */}
      {shownBanners.length > 0 && (
        <div className="pointer-events-none absolute inset-x-3 top-14 z-20 flex flex-col items-center gap-2 md:left-[400px]">
          {shownBanners.map((b) => (
            <AlertBanner
              key={b.id}
              report={b}
              place={placeOf(b)}
              onReplan={
                trip
                  ? () => {
                      setPlanReports(reports);
                      setBanners((x) => x.filter((y) => y.id !== b.id));
                    }
                  : undefined
              }
              onVote={(v) => {
                void castVote(b.id, v);
                setBanners((x) => x.filter((y) => y.id !== b.id));
              }}
              onDismiss={() => setBanners((x) => x.filter((y) => y.id !== b.id))}
            />
          ))}
        </div>
      )}

      {/* Top right: clock, simulation speed, theme. */}
      <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-paper/85 p-1 pl-3 text-sm shadow-sm backdrop-blur dark:border-white/10 dark:bg-night-2/85">
          <span className="font-mono tabular-nums" aria-label={t("app.clockLabel")}>
            {clock}
          </span>
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`rounded-full px-2 py-0.5 font-mono text-xs ${speed === s ? "bg-ink text-paper dark:bg-paper dark:text-ink" : "text-muted hover:text-ink dark:hover:text-paper"}`}
            >
              ×{s}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            setAlertsOpen((o) => !o);
            setSelected(null);
          }}
          aria-label={t("alerts.open")}
          aria-pressed={alertsOpen}
          className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full border border-line bg-paper/85 shadow-sm backdrop-blur dark:border-white/10 dark:bg-night-2/85"
        >
          {saved?.alerts?.on ? "🔔" : "🔕"}
        </button>
        <button
          onClick={() => {
            const next = lang === "ms" ? "en" : "ms";
            setLang(next);
            update((s) => ({ ...s, lang: next }));
          }}
          aria-label={t("app.languageLabel")}
          className="pointer-events-auto h-9 rounded-full border border-line bg-paper/85 px-3 text-xs font-semibold shadow-sm backdrop-blur dark:border-white/10 dark:bg-night-2/85"
        >
          {lang === "ms" ? "EN" : "BM"}
        </button>
        <button
          onClick={() => {
            const next = theme === "dark" ? "light" : "dark";
            setTheme(next);
            update((s) => ({ ...s, theme: next })); // saved only when the rider picks
          }}
          aria-label={theme === "dark" ? t("app.toLight") : t("app.toDark")}
          className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full border border-line bg-paper/85 shadow-sm backdrop-blur dark:border-white/10 dark:bg-night-2/85"
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
      </div>

      {/* Planner: a side panel on desktop, a bottom sheet on phones. */}
      <aside className="absolute inset-x-0 bottom-0 max-h-[45vh] overflow-y-auto rounded-t-3xl border-t border-line bg-paper/95 p-4 shadow-2xl backdrop-blur md:inset-y-3 md:left-3 md:right-auto md:max-h-none md:w-[372px] md:rounded-3xl md:border dark:border-white/10 dark:bg-night-2/95">
        <header className="mb-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">{t("app.kicker")}</p>
          <h1 className="text-xl font-semibold tracking-tight">{t("app.title")}</h1>
        </header>

        {alertsOpen && saved ? (
          <AlertsSheet
            net={net}
            saved={saved}
            mode={aMode}
            busy={aBusy}
            message={aMsg ?? (iosApp && !saved.alerts?.on && saved.following.stations.length + saved.following.lines.length === 0 ? "alerts.followAgain" : null)}
            onTurnOn={() => void alertsOn()}
            onTurnOff={() => void alertsOff()}
            onQuiet={(q) => update((s) => ({ ...s, alerts: { on: !!s.alerts?.on, quiet: q, lastSync: s.alerts?.lastSync ?? 0 } }))}
            onUnfollowStation={toggleFollowStation}
            onUnfollowLine={toggleFollowLine}
            onClose={() => setAlertsOpen(false)}
          />
        ) : nearbyOpen ? (
          <NearbySheet
            net={net}
            onFrom={(id) => {
              setHere(null);
              setFrom(id);
              setNearbyOpen(false);
            }}
            onTo={(id) => {
              setTo(id);
              setNearbyOpen(false);
            }}
            onShow={(id) => {
              setNearbyOpen(false);
              setSelected(id);
            }}
            onClose={() => setNearbyOpen(false)}
          />
        ) : selected ? (
          <StationCard
            net={net}
            stationId={selected}
            now={now}
            onFrom={() => {
              setFrom(selected);
              setSelected(null);
            }}
            onTo={() => {
              setTo(selected);
              setSelected(null);
            }}
            onClose={() => {
              setSelected(null);
              setReportingAt(null);
            }}
            reports={reports.filter((r) => r.stationId === selected)}
            client={client}
            deviceId={saved?.deviceId ?? ""}
            onVote={castVote}
            myVotes={saved?.votes ?? {}}
            following={!!saved?.following.stations.includes(selected)}
            onFollow={() => toggleFollowStation(selected)}
            startReporting={reportingAt === selected}
          />
        ) : (
          <div className="space-y-4">
            <div className="relative space-y-2">
              {here ? (
                <div>
                  <p className="mb-1 block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("plan.from")}</p>
                  <div className="flex items-center justify-between rounded-xl border border-line bg-white/60 px-3 py-2 text-[15px] dark:border-white/10 dark:bg-white/5">
                    <span>📍 {t("plan.fromHere")}</span>
                    <button onClick={() => setHere(null)} aria-label={t("plan.clear")} className="px-1 text-muted">
                      ✕
                    </button>
                  </div>
                </div>
              ) : (
                <StationSearch net={net} label={t("plan.from")} value={from} onChange={setFrom} />
              )}
              {!here && (
                <button onClick={() => void fromMyLocation()} disabled={locating} className="rounded-full border border-line px-3 py-1 text-xs font-medium disabled:opacity-50 dark:border-white/10">
                  {t("plan.myLocation")}
                </button>
              )}
              {nearMsg?.startsWith("near.") && (
                <p role="status" className="text-sm text-muted">
                  {t(nearMsg)}
                </p>
              )}
              <StationSearch net={net} label={t("plan.to")} value={to} onChange={setTo} />
              {!here && (
                <button onClick={swap} aria-label={t("plan.swap")} className="absolute right-2 top-[42px] z-10 grid h-8 w-8 translate-y-5 place-items-center rounded-full border border-line bg-paper text-sm shadow-sm dark:border-white/10 dark:bg-night-2">
                ⇅
              </button>
              )}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <label htmlFor="leave-mode" className="text-muted">
                {t("plan.leave")}
              </label>
              <select
                id="leave-mode"
                value={mode}
                onChange={(e) => {
                  const m = e.target.value as typeof mode;
                  setMode(m);
                  setLeaveAt(m === "now" ? "" : leaveAt || fmtClock(klSeconds(new Date()) + (m === "by" ? 3600 : 600)));
                }}
                className="rounded-lg border border-line bg-transparent px-2 py-1 dark:border-white/10"
              >
                <option value="now">{t("plan.now")}</option>
                <option value="at">{t("plan.at")}</option>
                <option value="by">{t("plan.by")}</option>
              </select>
              {mode !== "now" && <input aria-label={mode === "by" ? t("plan.arriveBy") : t("plan.leaveAt")} type="time" value={leaveAt} onChange={(e) => e.target.value && setLeaveAt(e.target.value)} className="rounded-lg border border-line bg-transparent px-2 py-1 dark:border-white/10" />}
              {(from || to) && (
                <button onClick={reset} className="ml-auto text-muted underline-offset-2 hover:underline">
                  {t("plan.clear")}
                </button>
              )}
            </div>

            {trip === null && <p className="rounded-xl bg-ink/5 p-3 text-sm dark:bg-white/5">{t("plan.noTrains")}</p>}
            {trip && (
              <TripResult
                net={net}
                trip={trip}
                arriveBy={trip.arriveBy}
                notes={trip.notes}
                blocked={trip.blocked}
                saved={isSaved}
                onSave={here ? undefined : saveTrip}
                startWalk={trip.startWalk}
                onGuide={openGuide}
              />
            )}
            {trip && (trip.changed || ignoreReports) && (
              <button onClick={() => setIgnoreReports((v) => !v)} className="text-sm underline underline-offset-2">
                {ignoreReports ? t("trip.withReports") : t("trip.withoutReports")}
              </button>
            )}

            {!from && !to && !here && saved && !saved.firstTimeDismissed && (
              <FirstTimeCard onNearby={() => setNearbyOpen(true)} onClose={() => update((s) => ({ ...s, firstTimeDismissed: true }))} />
            )}
            <button onClick={() => setNearbyOpen(true)} className="w-full rounded-xl border border-line px-3 py-2 text-sm font-medium dark:border-white/15">
              {t("near.button")}
            </button>
            {!from && !to && (
              <div className="space-y-4 text-sm text-muted">
                {saved && (
                  <SavedTrips
                    net={net}
                    trips={saved.savedTrips}
                    onPick={(f, to_) => {
                      setFrom(f);
                      setTo(to_);
                    }}
                    onRemove={(i) => update((s) => ({ ...s, savedTrips: s.savedTrips.filter((_, j) => j !== i) }))}
                  />
                )}
                <p>{t("app.intro")}</p>
                <LinePicker net={net} isolated={isolated} onPick={setIsolated} followed={saved?.following.lines ?? []} onFollow={toggleFollowLine} />
              </div>
            )}
            <div className="space-y-1">
              <button onClick={reportNearest} disabled={!client.available} className="w-full rounded-xl border border-dashed border-line px-3 py-2 text-sm font-medium disabled:opacity-50 dark:border-white/15">
                ⚠ {t("report.nearest")}
              </button>
              <p className="text-center text-[11px] text-muted">
                {offline ? t("reports.offline") : !client.available ? t("reports.unavailable") : live === "live" ? `● ${t("reports.live")}` : t("reports.reconnecting")}
              </p>
              {nearMsg && !nearMsg.startsWith("near.") && <p role="status" className="text-sm text-muted">{t(nearMsg)}</p>}
            </div>
            {saved && <InstallHint saved={saved} onDismiss={() => update((s) => ({ ...s, installHintDismissed: true }))} />}
            <a href="/guide" className="block text-sm font-medium underline underline-offset-2">
              {t("guide.link")}
            </a>
          </div>
        )}

        <footer className="mt-6 space-y-1 border-t border-line pt-3 text-[11px] leading-relaxed text-muted dark:border-white/10">
          <p>{t("app.simulated")}</p>
          <p>
            {t("app.dataCredit")}{" "}
            <a className="underline" href="https://data.gov.my" target="_blank" rel="noreferrer">
              data.gov.my
            </a>{" "}
            · {source === "live" ? t("app.dataLive") : t("app.dataBundled")}. {t("app.notAffiliated")}
          </p>
          <p className="flex flex-wrap gap-x-3 gap-y-1">
            <a className="underline" href="/privacy">
              {t("settings.privacy")}
            </a>
            <a className="underline" href="/terms">
              {t("footer.terms")}
            </a>
            <a className="underline" href="/can-do">
              {t("footer.canDo")}
            </a>
            {REPO && (
              <>
                <a className="underline" href={REPO} target="_blank" rel="noreferrer">
                  {t("footer.code")}
                </a>
                <a className="underline" href={`${REPO.replace(/\/$/, "")}/issues`} target="_blank" rel="noreferrer">
                  {t("footer.problem")}
                </a>
              </>
            )}
            <button
              className="underline"
              onClick={() => {
                clearSaved();
                const fresh = loadSaved();
                setSaved(fresh);
                setNearMsg("settings.cleared");
              }}
            >
              {t("settings.clear")}
            </button>
          </p>
        </footer>
      </aside>
      {guide && <RideWithMe net={net} trip={guide.trip} startAt={guide.startAt} startWalk={guide.trip.startWalk} toStation={guide.to} now={now} onClose={() => setGuide(null)} />}
    </main>
    </I18nProvider>
  );
}
