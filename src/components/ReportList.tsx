"use client";

import { useState } from "react";
import { useT } from "@/i18n";
import type { Report } from "@/lib/reports/status";
import { KIND_COLOR, KIND_ICON, KIND_KEY } from "./reportStyle";

export function riders(r: Report) {
  return 1 + r.stillCount;
}

/** Live reports at a station, each with Still there / Cleared / Flag. */
export function ReportList({ reports, available, onVote, now }: { reports: Report[]; available: boolean; onVote: (id: string, v: "still" | "cleared" | "flag") => Promise<boolean>; now: number }) {
  const t = useT();
  const [voted, setVoted] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<string | null>(null);
  if (!available) return <p className="text-sm text-muted">{t("reports.unavailable")}</p>;
  if (!reports.length) return <p className="text-sm text-muted">{t("reports.none")}</p>;
  const vote = async (id: string, v: "still" | "cleared" | "flag") => {
    setVoted((m) => ({ ...m, [id]: v }));
    setFailed(null);
    const ok = await onVote(id, v);
    if (!ok) setFailed(id);
    if (!ok)
      setVoted((m) => {
        const next = { ...m };
        delete next[id];
        return next;
      });
  };
  return (
    <ul className="space-y-2">
      {reports.map((r) => {
        const mins = Math.floor((now - r.lastSeenAt) / 60_000);
        const n = riders(r);
        return (
          <li key={r.id} className="rounded-xl border border-line p-2.5 text-sm dark:border-white/10" style={{ boxShadow: `inset 3px 0 0 ${KIND_COLOR[r.kind]}`, opacity: r.status === "confirmed" ? 1 : 0.8 }}>
            <p className="font-medium">
              <span aria-hidden>{KIND_ICON[r.kind]}</span> {t(KIND_KEY[r.kind])}
            </p>
            {r.note && <p className="mt-0.5">“{r.note}”</p>}
            <p className="mt-0.5 text-xs text-muted">
              {r.source === "official" ? (
                <>
                  {t("reports.official")}
                  {r.sourceUrl && (
                    <>
                      {" · "}
                      <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                        {t("reports.source")}
                      </a>
                    </>
                  )}
                </>
              ) : (
                <>
                  {t("reports.rider")} · {t(r.status === "confirmed" ? "reports.confirmed" : "reports.unconfirmed")} · {n === 1 ? t("reports.oneRider") : t("reports.riders", { n })}
                </>
              )}{" "}
              · {mins < 1 ? t("reports.justNow") : t("reports.ago", { n: mins })}
            </p>
            {failed === r.id && <p role="status" className="mt-1.5 text-xs text-red-700 dark:text-red-300">{t("report.failed")}</p>}
            {r.source === "rider" &&
              (voted[r.id] ? (
                <p className="mt-1.5 text-xs text-muted">{t("reports.thanks")}</p>
              ) : (
                <div className="mt-1.5 flex gap-1.5">
                  <button onClick={() => vote(r.id, "still")} className="rounded-lg border border-line px-2 py-1 text-xs dark:border-white/10">
                    {t("reports.still")}
                  </button>
                  <button onClick={() => vote(r.id, "cleared")} className="rounded-lg border border-line px-2 py-1 text-xs dark:border-white/10">
                    {t("reports.cleared")}
                  </button>
                  <button onClick={() => vote(r.id, "flag")} className="ml-auto rounded-lg px-2 py-1 text-xs text-muted">
                    {t("reports.flag")}
                  </button>
                </div>
              ))}
          </li>
        );
      })}
    </ul>
  );
}
