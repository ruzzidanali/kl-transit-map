"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { fmtDistance, locate } from "@/lib/locate";
import { nearestStations } from "@/lib/nearby";
import type { Network } from "@/lib/network";
import { DirectionsMenu } from "./DirectionsMenu";
import { LineBadge } from "./LineBadge";

type Props = { net: Network; onFrom: (id: string) => void; onTo: (id: string) => void; onShow: (id: string) => void; onClose: () => void };

/** The 5 stations nearest the rider, with walk times, directions, and From / To buttons. */
export function NearbySheet({ net, onFrom, onTo, onShow, onClose }: Props) {
  const t = useT();
  const [state, setState] = useState<{ status: "locating" | "ok" | "denied" | "unavailable"; at?: { lat: number; lon: number } }>({ status: "locating" });
  const [stepFreeOnly, setStepFreeOnly] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void locate().then((r) => {
      if (!live) return;
      setState(typeof r === "string" ? { status: r } : { status: "ok", at: r });
    });
    return () => {
      live = false;
    };
  }, [attempt]);

  const list = state.at ? nearestStations(net.stations, state.at, 5, { stepFreeOnly }) : [];
  const lineOf = (id: string) => net.lines.find((l) => l.id === id)!;

  return (
    <section aria-labelledby="near-title" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="near-title" className="text-lg font-semibold">
          {t("near.title")}
        </h2>
        <button onClick={onClose} className="text-sm text-muted underline-offset-2 hover:underline">
          {t("near.close")}
        </button>
      </div>
      <p className="text-[11px] text-muted">{t("near.privacy")}</p>

      {state.status === "locating" && (
        <p role="status" className="text-sm text-muted">
          {t("near.locating")}
        </p>
      )}
      {(state.status === "denied" || state.status === "unavailable") && (
        <div role="alert" className="space-y-2 rounded-xl bg-ink/5 p-3 text-sm dark:bg-white/5">
          <p>{t(state.status === "denied" ? "near.denied" : "near.unavailable")}</p>
          <button
            onClick={() => {
              setState({ status: "locating" });
              setAttempt((a) => a + 1);
            }}
            className="font-medium underline underline-offset-2"
          >
            {t("near.retry")}
          </button>
        </div>
      )}

      {state.status === "ok" && (
        <>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={stepFreeOnly} onChange={(e) => setStepFreeOnly(e.target.checked)} />
            ♿ {t("near.stepFree")}
          </label>
          {list.length === 0 && <p className="text-sm text-muted">{t("near.none")}</p>}
          <ul className="space-y-2">
            {list.map(({ station, metres, minutes, far }) => (
              <li key={station.id} className="rounded-2xl border border-line bg-white/60 p-3 dark:border-white/10 dark:bg-white/5">
                <button onClick={() => onShow(station.id)} className="flex w-full flex-wrap items-center gap-1.5 text-left">
                  <span className="mr-1 font-semibold">{station.name}</span>
                  {[...new Set(station.platforms.map((p) => p.lineId))].map((lid) => (
                    <LineBadge key={lid} line={lineOf(lid)} />
                  ))}
                  {station.stepFree && (
                    <span className="rounded-md border border-line px-1.5 text-[10px] dark:border-white/10" title={t("near.stepFreeBadge")}>
                      ♿
                    </span>
                  )}
                </button>
                <p className="mt-1 text-sm text-muted">{far ? t("near.far", { m: fmtDistance(metres) }) : t("near.walk", { m: fmtDistance(metres), n: Math.max(1, minutes) })}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <DirectionsMenu lat={station.lat} lon={station.lon} />
                  <button onClick={() => onFrom(station.id)} className="rounded-full border border-line px-3 py-1 text-xs font-medium dark:border-white/10">
                    {t("near.from")}
                  </button>
                  <button onClick={() => onTo(station.id)} className="rounded-full border border-line px-3 py-1 text-xs font-medium dark:border-white/10">
                    {t("near.to")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
