"use client";

import { lineName, useT } from "@/i18n";
import type { Network } from "@/lib/network";
import { LineBadge } from "./LineBadge";

/** Tap a line to show only it (and its trains); tap again to show everything. */
export function LinePicker({ net, isolated, onPick, followed = [], onFollow }: { net: Network; isolated: string | null; onPick: (id: string | null) => void; followed?: string[]; onFollow?: (id: string) => void }) {
  const t = useT();
  return (
    <div className="space-y-2">
    <div role="group" aria-label={t("pick.label")} className="flex flex-wrap gap-1.5">
      {net.lines.map((l) => (
        <button
          key={l.id}
          aria-pressed={isolated === l.id}
          onClick={() => onPick(isolated === l.id ? null : l.id)}
          className={`rounded-lg p-0.5 transition ${isolated && isolated !== l.id ? "opacity-35" : ""} ${isolated === l.id ? "ring-2 ring-ink dark:ring-paper" : ""}`}
        >
          <LineBadge line={{ ...l, name: lineName(t, l) }} />
        </button>
      ))}
    </div>
    {isolated && onFollow && (
      <button onClick={() => onFollow(isolated)} aria-pressed={followed.includes(isolated)} className="rounded-lg border border-line px-2.5 py-1 text-xs dark:border-white/10">
        {followed.includes(isolated) ? `🔔 ${t("follow.lineOn")}` : `🔕 ${t("follow.line")}`}
      </button>
    )}
    </div>
  );
}
