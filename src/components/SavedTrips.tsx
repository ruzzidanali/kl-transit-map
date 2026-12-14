"use client";

import { useT } from "@/i18n";
import type { Network } from "@/lib/network";
import type { Saved } from "@/lib/store";

/** Trips saved on this phone; tap to plan, × to remove. */
export function SavedTrips({ net, trips, onPick, onRemove }: { net: Network; trips: Saved["savedTrips"]; onPick: (from: string, to: string) => void; onRemove: (i: number) => void }) {
  const t = useT();
  if (!trips.length) return null;
  const name = (id: string) => net.stations.find((s) => s.id === id)?.name ?? id;
  return (
    <div>
      <h2 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("saved.title")}</h2>
      <ul className="flex flex-wrap gap-1.5">
        {trips.map((trip, i) => (
          <li key={`${trip.from}-${trip.to}`} className="flex items-center rounded-full border border-line text-sm dark:border-white/10">
            <button onClick={() => onPick(trip.from, trip.to)} className="py-1 pl-3 pr-1">
              ★ {trip.label || `${name(trip.from)} → ${name(trip.to)}`}
            </button>
            <button onClick={() => onRemove(i)} aria-label={t("saved.remove")} className="px-2 py-1 text-muted">
              ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
