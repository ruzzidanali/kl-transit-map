"use client";

import { useState } from "react";
import { useT } from "@/i18n";
import type { Report } from "@/lib/reports/status";
import type { DictKey } from "@/i18n/en";
import type { MyVotes, VoteChoice } from "@/lib/reports/votes";
import { KIND_COLOR, KIND_ICON, KIND_KEY } from "./reportStyle";

export function riders(r: Report) {
  return 1 + r.stillCount;
}

const CHOICE_KEY = { still: "reports.still", cleared: "reports.cleared", flag: "reports.flag" } as const;

/** Live reports at a station, each with Still there / Cleared / Flag. What this phone already said is remembered (on the phone). */
export function ReportList({ reports, available, onVote, myVotes, now }: { reports: Report[]; available: boolean; onVote: (id: string, v: VoteChoice) => Promise<DictKey | null>; myVotes: MyVotes; now: number }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; key: DictKey } | null>(null);
  if (!available) return <p className="text-sm text-muted">{t("reports.unavailable")}</p>;
  if (!reports.length) return <p className="text-sm text-muted">{t("reports.none")}</p>;
  const vote = async (id: string, v: VoteChoice) => {
    if (busy) return;
    setBusy(id);
    setFailed(null);
    const err = await onVote(id, v);
    setBusy(null);
    if (err) setFailed({ id, key: err });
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
            {failed?.id === r.id && <p role="status" className="mt-1.5 text-xs text-red-700 dark:text-red-300">{t(failed.key)}</p>}
            {r.source === "rider" && (
              <VoteRow mine={myVotes[r.id]?.v} busy={busy === r.id} onVote={(v) => vote(r.id, v)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function VoteRow({ mine, busy, onVote }: { mine?: VoteChoice; busy: boolean; onVote: (v: VoteChoice) => void }) {
  const t = useT();
  const btn = "rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50 dark:border-white/10";
  if (mine === "flag") return <p className="mt-1.5 text-xs text-muted">{t("reports.thanks")}</p>;
  if (mine) {
    // Things change at a station: you can switch between Still there and Cleared.
    const other: VoteChoice = mine === "still" ? "cleared" : "still";
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted">{t("vote.you", { v: t(CHOICE_KEY[mine]) })}</span>
        <button disabled={busy} onClick={() => onVote(other)} className={btn}>
          {t("vote.change", { v: t(CHOICE_KEY[other]) })}
        </button>
      </div>
    );
  }
  return (
    <div className="mt-1.5 flex gap-1.5">
      <button disabled={busy} onClick={() => onVote("still")} className={btn}>
        {t("reports.still")}
      </button>
      <button disabled={busy} onClick={() => onVote("cleared")} className={btn}>
        {t("reports.cleared")}
      </button>
      <button disabled={busy} onClick={() => onVote("flag")} className="ml-auto rounded-lg px-2 py-1 text-xs text-muted disabled:opacity-50">
        {t("reports.flag")}
      </button>
    </div>
  );
}
