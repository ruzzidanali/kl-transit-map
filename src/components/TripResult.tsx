"use client";

import { lineName, useT } from "@/i18n";
import { fmtClock, fmtMins } from "@/lib/drawing";
import type { Network } from "@/lib/network";
import type { Trip, TripNote } from "@/lib/route";
import { doorToDoor, type StartWalk } from "@/lib/guide/steps";
import { fmtDistance } from "@/lib/locate";
import { DirectionsMenu } from "./DirectionsMenu";
import { KIND_ICON, KIND_KEY } from "./reportStyle";
import { LineBadge } from "./LineBadge";

/** The planned trip: total time, then each train (line, direction, stops) and each change. */
type Props = {
  net: Network;
  trip: Trip;
  arriveBy?: { leaveAt: number | null; target: number };
  notes?: TripNote[];
  /** A closure at the trip's own start or end that can't be routed around. */
  blocked?: boolean;
  saved?: boolean;
  onSave?: () => void;
  /** Walk from the rider's location to the first station ("From: my location"). */
  startWalk?: StartWalk;
  /** Opens "Ride with me". */
  onGuide?: () => void;
};

export function TripResult({ net, trip, arriveBy, notes = [], blocked = false, saved = false, onSave, startWalk, onGuide }: Props) {
  const t = useT();
  const name = (id: string) => net.stations.find((s) => s.id === id)?.name ?? id;
  const line = (id: string) => net.lines.find((l) => l.id === id)!;
  const changes = Math.max(0, trip.legs.length - 1);
  const firstWait = trip.legs[0]?.waitSec ?? 0;
  // Counting the walk from the rider's location, when there is one.
  const door = doorToDoor(trip, startWalk);
  const walksIn = !!startWalk && !startWalk.far;
  const walksAfter = (i: number) => trip.walks.filter((w) => w.after === i);
  const isLast = (i: number) => i === trip.legs.length - 1;
  const walkRow = (w: Trip["walks"][number], k: number) => (
    <li key={`w${w.after}-${k}`} className="flex items-center gap-2 pl-1 text-sm text-muted">
      <span aria-hidden>🚶</span>
      {w.from === w.to
        ? t("trip.changeAt", { s: name(w.from), t: fmtMins(w.seconds) })
        : t("trip.walkFrom", { a: name(w.from), b: name(w.to), t: fmtMins(w.seconds) }) + (isLast(w.after) ? "" : t("trip.thenChange"))}
    </li>
  );

  return (
    <section aria-label={t("trip.label")} className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-4xl font-medium tracking-tight">
            {door.minutes}
            <span className="ml-1 text-base text-muted">{t("trip.min")}</span>
          </p>
          <p className="text-sm text-muted">
            {walksIn ? `${fmtClock(door.start)} → ${fmtClock(trip.arrive)}` : trip.legs.length ? `${fmtClock(trip.legs[0].depart)} → ${fmtClock(trip.arrive)}` : t("trip.walk")} ·{" "}
            {changes === 0 ? t("trip.noChanges") : changes === 1 ? t("trip.oneChange") : t("trip.changes", { n: changes })}
          </p>
        </div>
        {onSave && (
          <button onClick={onSave} disabled={saved} aria-pressed={saved} className="shrink-0 rounded-full border border-line px-3 py-1 text-xs dark:border-white/10">
            {saved ? `★ ${t("trip.saved")}` : `☆ ${t("trip.save")}`}
          </button>
        )}
        {!arriveBy && firstWait > 30 * 60 && <p className="max-w-40 text-right text-xs text-muted">{t("trip.firstTrain")}</p>}
      </div>

      {onGuide && (
        <button onClick={onGuide} className="w-full rounded-xl bg-ink py-2.5 text-sm font-semibold text-paper dark:bg-paper dark:text-ink">
          {t("ride.button")}
        </button>
      )}

      {blocked && (
        <p role="alert" className="rounded-xl border border-red-600/40 bg-red-600/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          ⛔ {t("trip.blocked", { s: notes.filter((n) => n.kind === "closed" && n.stationId).map((n) => name(n.stationId!)).join(", ") })}
        </p>
      )}
      {notes.length > 0 && (
        <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("trip.reports")}</p>
          <ul className="space-y-0.5">
            {notes.map((n) => (
              <li key={n.reportId}>
                <span aria-hidden>{KIND_ICON[n.kind]} </span>
                {t(KIND_KEY[n.kind])} · {n.stationId ? name(n.stationId) : lineName(t, net.lines.find((l) => l.id === n.lineId)!)}
                <span className="text-muted">
                  {" "}
                  · {t(n.status === "confirmed" ? "reports.confirmed" : "reports.unconfirmed")}
                  {n.later ? ` · ${t("trip.later")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {arriveBy &&
        (arriveBy.leaveAt !== null ? (
          <p className="rounded-xl bg-ink/5 px-3 py-2 text-sm dark:bg-white/5">
            <strong>{t("trip.leaveBy", { t: fmtClock(arriveBy.leaveAt) })}</strong> · {t("trip.arriveAt", { t: fmtClock(trip.arrive) })}
            {arriveBy.target - trip.arrive >= 60 ? ` (${t("trip.early", { n: Math.round((arriveBy.target - trip.arrive) / 60) })})` : ""}
          </p>
        ) : (
          <p className="rounded-xl bg-ink/5 px-3 py-2 text-sm dark:bg-white/5">{t("trip.noneInTime", { t: fmtClock(arriveBy.target), a: fmtClock(trip.arrive) })}</p>
        ))}
      <ol className="relative space-y-3">
        {startWalk && (
          <li className="flex flex-wrap items-center gap-2 pl-1 text-sm">
            <span aria-hidden>{startWalk.far ? "🚗" : "🚶"}</span>
            <span>
              {startWalk.far
                ? t("trip.farToStation", { s: name(startWalk.stationId), m: fmtDistance(startWalk.metres ?? 0) })
                : t("trip.walkToStation", { s: name(startWalk.stationId), n: startWalk.minutes })}
            </span>
            {(() => {
              const st = net.stations.find((x) => x.id === startWalk.stationId);
              return st ? <DirectionsMenu lat={st.lat} lon={st.lon} /> : null;
            })()}
          </li>
        )}
        {walksAfter(-1).map(walkRow)}
        {trip.legs.map((leg, i) => {
          const l = line(leg.lineId);
          const stops = leg.stations.length - 1;
          return (
            <li key={i} className="space-y-3">
              <div className="rounded-2xl border border-line bg-white/60 p-3.5 dark:border-white/10 dark:bg-white/5" style={{ boxShadow: `inset 4px 0 0 ${l.color}` }}>
                <div className="flex items-center gap-2">
                  <LineBadge line={{ ...l, name: lineName(t, l) }} />
                  <span className="text-sm font-medium">{lineName(t, l)}</span>
                </div>
                <p className="mt-2 text-[15px]">
                  {t("trip.boardAt")} <strong>{name(leg.stations[0])}</strong> {t("trip.towards")} <strong>{leg.towards}</strong>
                </p>
                <p className="mt-1 text-sm text-muted">
                  {fmtClock(leg.depart)} · {t("trip.wait", { t: fmtMins(leg.waitSec) })} · {t(stops === 1 ? "trip.stop" : "trip.stops", { n: stops })} · {t("trip.getOffAt")} {name(leg.stations[leg.stations.length - 1])} {fmtClock(leg.arrive)}
                </p>
              </div>
              {walksAfter(i).length > 0 && <ul className="space-y-3">{walksAfter(i).map(walkRow)}</ul>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
