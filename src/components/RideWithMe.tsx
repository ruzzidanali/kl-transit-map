"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { lineName, useT } from "@/i18n";
import { fmtClock } from "@/lib/drawing";
import { chime } from "@/lib/chime";
import { buildSteps, clockOnTrip, rideProgress, stepAt, type StartWalk, type Step } from "@/lib/guide/steps";
import type { Network } from "@/lib/network";
import type { Trip } from "@/lib/route";
import { fmtDistance } from "@/lib/locate";
import { DirectionsMenu } from "./DirectionsMenu";
import { LineBadge } from "./LineBadge";

gsap.registerPlugin(useGSAP);

/** `startAt`: the real moment the trip starts (its date matters for trips planned for tomorrow). */
type Props = { net: Network; trip: Trip; startAt: Date; startWalk?: StartWalk; toStation: string; now: () => Date; onClose: () => void };

/** Full-screen, one step at a time: from the rider's location (or the first station) to the exit. */
export function RideWithMe({ net, trip, startAt, startWalk, toStation, now, onClose }: Props) {
  const t = useT();
  const steps = useMemo(() => buildSteps(net, trip, startWalk, toStation), [net, trip, startWalk, toStation]);
  // Seconds on the trip's own day, so tomorrow's trip waits on step 1 and a late trip carries on past midnight.
  const clock = () => clockOnTrip(trip.start, startAt, now());
  const [sec, setSec] = useState(clock);
  // A manual Back/Next holds until the timetable moves on to another step.
  const [manual, setManual] = useState<{ index: number; auto: number } | null>(null);
  const alerted = useRef(new Set<number>());
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => setSec(clockOnTrip(trip.start, startAt, now())), 1000);
    return () => clearInterval(id);
  }, [now, trip.start, startAt]);

  // Keep the screen on while the guide is open (where the phone allows it). The browser drops the lock
  // whenever the page is hidden (e.g. after opening Directions), so ask again when it comes back.
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<Lock> } };
    if (!nav.wakeLock) return;
    let lock: Lock | null = null;
    let closed = false;
    const request = () => {
      nav.wakeLock!.request("screen")
        .then((l) => {
          if (closed) void l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") request();
    };
    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);

  const auto = stepAt(steps, sec);
  const index = Math.min(steps.length - 1, manual && manual.auto === auto ? manual.index : auto);
  const waiting = sec < steps[0].at - 10 * 60;
  const step = steps[index];
  const progress = step.kind === "ride" ? rideProgress(step, sec) : null;

  // One stop before getting off: banner + chime + vibration (Android; iPhone browsers can't vibrate). Once per ride,
  // and only when the guide is following the clock (not while the rider is browsing ahead with Next).
  const soon = !!progress?.alightSoon && step.kind === "ride" && index === auto;
  useEffect(() => {
    if (!soon || step.kind !== "ride" || alerted.current.has(step.leg)) return;
    alerted.current.add(step.leg);
    chime();
    try {
      navigator.vibrate?.([300, 150, 300]);
    } catch {
      // not supported
    }
  }, [soon, step]);

  useGSAP(
    () => {
      if (!card.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(card.current, { x: 24, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.35, ease: "power2.out" });
    },
    { dependencies: [index] },
  );

  const name = (id: string) => net.stations.find((s) => s.id === id)?.name ?? id;
  const station = (id: string) => net.stations.find((s) => s.id === id);
  const line = (id: string) => net.lines.find((l) => l.id === id)!;

  const body = (s: Step) => {
    switch (s.kind) {
      case "walkTo": {
        const st = station(s.stationId);
        return (
          <>
            <p className="text-4xl">{s.far ? "🚗" : "🚶"}</p>
            <h2 className="text-2xl font-semibold">{t(s.far ? "ride.getTo" : "ride.walkTo", { s: name(s.stationId) })}</h2>
            <p className="text-muted">{s.far ? t("ride.farHint", { m: fmtDistance(s.metres ?? 0) }) : t("ride.walkToHint", { n: s.minutes })}</p>
            {st && <DirectionsMenu lat={st.lat} lon={st.lon} />}
          </>
        );
      }
      case "enter":
        return (
          <>
            <p className="text-4xl">🎫</p>
            <h2 className="text-2xl font-semibold">{t("ride.enter", { s: name(s.stationId) })}</h2>
            <p className="text-muted">{t("ride.enterHint")}</p>
            <a href="/guide#h-pay-gates" target="_blank" rel="noreferrer" className="text-sm font-medium underline underline-offset-2">
              {t("ride.howToPay")}
            </a>
          </>
        );
      case "platform": {
        const l = line(s.lineId);
        return (
          <>
            <LineBadge line={{ ...l, name: lineName(t, l) }} size="md" />
            <h2 className="text-2xl font-semibold">{t("ride.platform", { t: s.towards })}</h2>
            <p className="text-muted">{t("ride.platformHint", { t: s.towards, c: fmtClock(s.depart) })}</p>
          </>
        );
      }
      case "ride": {
        const l = line(s.lineId);
        const p = rideProgress(s, sec);
        const last = s.stops[s.stops.length - 1].stationId;
        return (
          <>
            <LineBadge line={{ ...l, name: lineName(t, l) }} size="md" />
            <h2 className="font-mono text-4xl font-medium">{p.left === 1 ? t("ride.oneStopLeft") : t("ride.stopsLeft", { n: p.left })}</h2>
            {p.alightSoon ? (
              <p role="alert" className="rounded-xl bg-amber-400/25 px-3 py-2 font-semibold">
                🔔 {t("ride.getOffNext", { s: name(last) })}
              </p>
            ) : (
              p.next && <p className="text-muted">{t("ride.nextStop", { s: name(p.next) })}</p>
            )}
            <ol className="mt-2 max-h-56 space-y-1 overflow-auto text-sm" style={{ borderLeft: `3px solid ${l.color}` }}>
              {s.stops.map((stop, k) => (
                <li key={stop.stationId} className={`pl-3 ${k <= p.passed ? "text-muted line-through decoration-1" : ""} ${k === s.stops.length - 1 ? "font-semibold" : ""}`}>
                  {k <= p.passed ? "✓ " : ""}
                  {name(stop.stationId)} <span className="font-mono text-xs text-muted">{fmtClock(stop.time)}</span>
                </li>
              ))}
            </ol>
          </>
        );
      }
      case "change":
        return (
          <>
            <p className="text-4xl">🔁</p>
            <h2 className="text-2xl font-semibold">{t("ride.changeTo", { l: lineName(t, line(s.toLineId)) })}</h2>
            <p className="font-medium">{t("ride.change", { s: name(s.stationId) })}</p>
            <p className="text-muted">
              {s.toStationId !== s.stationId ? t("ride.changeWalk", { s: name(s.toStationId), n: Math.max(1, Math.round(s.seconds / 60)) }) : t("ride.changeSame", { n: Math.max(1, Math.round(s.seconds / 60)) })}
            </p>
          </>
        );
      case "exit":
        return (
          <>
            <p className="text-4xl">🎉</p>
            <h2 className="text-2xl font-semibold">{t("ride.exit", { s: name(s.stationId) })}</h2>
            <p className="text-muted">{t("ride.exitHint")}</p>
          </>
        );
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ride-title" className="fixed inset-0 z-50 flex flex-col bg-paper text-ink dark:bg-night dark:text-paper">
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 dark:border-white/10">
        <div>
          <h1 id="ride-title" className="text-sm font-semibold">
            🧭 {t("ride.title")}
          </h1>
          <p className="text-xs text-muted">{t("ride.step", { i: index + 1, n: steps.length })}</p>
        </div>
        <button onClick={onClose} className="rounded-full border border-line px-3 py-1 text-sm dark:border-white/10">
          {t("ride.close")}
        </button>
      </header>

      <ol aria-hidden className="flex gap-1 px-5 pt-3">
        {steps.map((_, k) => (
          <li key={k} className={`h-1 flex-1 rounded-full ${k <= index ? "bg-ink dark:bg-paper" : "bg-line dark:bg-white/10"}`} />
        ))}
      </ol>

      <div ref={card} aria-live="polite" className="flex flex-1 flex-col justify-center gap-3 overflow-auto px-6 py-6">
        {body(step)}
      </div>

      <footer className="space-y-2 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 dark:border-white/10">
        {waiting && <p className="text-center text-sm font-medium">{t("ride.later", { c: fmtClock(steps[0].at % 86400) })}</p>}
        <p className="text-center text-[11px] text-muted">{t("ride.timetable")}</p>
        <div className="flex gap-2">
          <button
            onClick={() => setManual({ index: Math.max(0, index - 1), auto })}
            disabled={index === 0}
            className="flex-1 rounded-xl border border-line py-3 font-medium disabled:opacity-40 dark:border-white/10"
          >
            ← {t("ride.back")}
          </button>
          {index !== auto ? (
            <button onClick={() => setManual(null)} className="flex-1 rounded-xl border border-line py-3 text-sm dark:border-white/10">
              {t("ride.now")}
            </button>
          ) : null}
          <button
            onClick={() => setManual({ index: Math.min(steps.length - 1, index + 1), auto })}
            disabled={index === steps.length - 1}
            className="flex-1 rounded-xl bg-ink py-3 font-semibold text-paper disabled:opacity-40 dark:bg-paper dark:text-ink"
          >
            {t("ride.next")} →
          </button>
        </div>
      </footer>
    </div>
  );
}
