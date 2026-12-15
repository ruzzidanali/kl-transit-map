"use client";

import { useEffect, useState } from "react";
import { lineName, useT } from "@/i18n";
import { fmtMins } from "@/lib/drawing";
import type { Network } from "@/lib/network";
import type { ReportsClient } from "@/lib/reports/client";
import type { Report } from "@/lib/reports/status";
import { nextDepartures, type Departure } from "@/lib/trains";
import { ReportList } from "./ReportList";
import type { DictKey } from "@/i18n/en";
import type { MyVotes, VoteChoice } from "@/lib/reports/votes";
import { ReportSheet } from "./ReportSheet";
import { LineBadge } from "./LineBadge";

const andList = (xs: string[], and: string) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}`);

type Props = {
  net: Network;
  stationId: string;
  now: () => Date;
  onFrom: () => void;
  onTo: () => void;
  onClose: () => void;
  reports: Report[];
  client: ReportsClient;
  deviceId: string;
  onVote: (id: string, v: VoteChoice) => Promise<DictKey | null>;
  myVotes: MyVotes;
  following: boolean;
  onFollow: () => void;
  /** Open straight into the report form (from "Report what's happening"). */
  startReporting?: boolean;
};

/** A station's lines, interchanges and the next simulated departures, refreshed every 2 s. */
export function StationCard({ net, stationId, now, onFrom, onTo, onClose, reports, client, deviceId, onVote, myVotes, following, onFollow, startReporting = false }: Props) {
  const [reporting, setReporting] = useState(startReporting);
  useEffect(() => setReporting(startReporting), [stationId, startReporting]);
  const t = useT();
  const station = net.stations.find((s) => s.id === stationId)!;
  const [deps, setDeps] = useState<Departure[]>(() => nextDepartures(net, stationId, now(), 12));
  useEffect(() => {
    const update = () => setDeps(nextDepartures(net, stationId, now(), 12));
    update();
    const t = setInterval(update, 2000);
    return () => clearInterval(t);
  }, [net, stationId, now]);
  const lineIds = [...new Set(station.platforms.map((p) => p.lineId))];
  // One row per line and direction, with its next two trains.
  const groups: { key: string; lineId: string; towards: string; times: number[] }[] = [];
  for (const d of deps) {
    const key = `${d.lineId}:${d.dir}`;
    const g = groups.find((x) => x.key === key);
    if (!g) groups.push({ key, lineId: d.lineId, towards: d.towards, times: [d.inSec] });
    else if (g.times.length < 2) g.times.push(d.inSec);
  }
  const line = (id: string) => net.lines.find((l) => l.id === id)!;
  const walks = net.walks.filter((w) => w.a === stationId || w.b === stationId).map((w) => ({ to: w.a === stationId ? w.b : w.a, seconds: w.seconds }));
  const name = (id: string) => net.stations.find((s) => s.id === id)?.name ?? id;

  return (
    <section aria-label={`${station.name} station`} className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{station.name}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {lineIds.map((id) => (
              <LineBadge key={id} line={{ ...line(id), name: lineName(t, line(id)) }} />
            ))}
          </div>
        </div>
        <button onClick={onClose} aria-label={t("station.close")} className="rounded-full p-1.5 text-muted hover:bg-ink/5 dark:hover:bg-white/10">
          ✕
        </button>
      </div>

      <div className="flex gap-2">
        <button onClick={onFrom} className="flex-1 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-ink/5 dark:border-white/10 dark:hover:bg-white/10">
          {t("station.fromHere")}
        </button>
        <button onClick={onTo} className="flex-1 rounded-xl bg-ink px-3 py-2 text-sm font-medium text-paper hover:opacity-90 dark:bg-paper dark:text-ink">
          {t("station.toHere")}
        </button>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setReporting((r) => !r)} disabled={!client.available} className="flex-1 rounded-xl border border-line px-3 py-2 text-sm font-medium disabled:opacity-40 dark:border-white/10">
          ⚠ {t("report.button")}
        </button>
        <button onClick={onFollow} aria-pressed={following} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium ${following ? "border-ink dark:border-paper" : "border-line dark:border-white/10"}`}>
          {following ? `🔔 ${t("follow.following")}` : `🔕 ${t("follow.follow")}`}
        </button>
      </div>
      {reporting && <ReportSheet net={net} stationId={stationId} deviceId={deviceId} client={client} onClose={() => setReporting(false)} />}
      <div>
        <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("reports.title")}</h3>
        <ReportList reports={reports} available={client.available} onVote={onVote} myVotes={myVotes} now={now().getTime()} />
      </div>

      <div>
        <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("station.nextTrains")}</h3>
        {groups.length ? (
          <ul className="divide-y divide-line dark:divide-white/10">
            {groups.map((g) => (
              <li key={g.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <LineBadge line={line(g.lineId)} />
                  <span className="truncate">{t("trip.towards")} {g.towards}</span>
                </span>
                <span className="shrink-0 font-mono tabular-nums">{g.times.map((x) => (x < 45 ? t("station.now") : fmtMins(x))).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t("station.noMore")}</p>
        )}
      </div>

      {walks.length > 0 && (
        <p className="text-sm text-muted">
          🚶 {t("station.walkLink", { list: walks.map((w) => `${name(w.to)} (${fmtMins(w.seconds)})`).join(", ") })}
        </p>
      )}
      <p className="text-sm text-muted">{station.stepFree ? `♿ ${t("station.stepFree")}` : t("station.notStepFree")}</p>
      {lineIds.length > 1 && <p className="text-sm text-muted">{t("station.interchange", { list: andList(lineIds.map((id) => lineName(t, line(id))), t("station.and")) })}</p>}
    </section>
  );
}
