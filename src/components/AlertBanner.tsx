"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { useT } from "@/i18n";
import type { Report } from "@/lib/reports/status";
import { riders } from "./ReportList";
import { KIND_COLOR, KIND_ICON, KIND_KEY } from "./reportStyle";

type Props = { report: Report; place: string; onReplan?: () => void; onVote: (v: "still" | "cleared") => void; onDismiss: () => void };

/** A new report on your trip or a followed station/line. Announced politely to screen readers. */
export function AlertBanner({ report, place, onReplan, onVote, onDismiss }: Props) {
  const t = useT();
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const tw = gsap.from(el.current, { y: -24, opacity: 0, duration: 0.45, ease: "power3.out" });
    return () => {
      tw.revert();
    };
  }, [report.id]);
  const n = riders(report);
  const mins = Math.floor((Date.now() - report.lastSeenAt) / 60_000);
  return (
    <div ref={el} role="status" aria-live="polite" className="pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-paper/95 p-3 shadow-xl backdrop-blur dark:border-white/10 dark:bg-night-2/95" style={{ boxShadow: `inset 4px 0 0 ${KIND_COLOR[report.kind]}` }}>
      <p className="text-sm font-semibold">
        <span aria-hidden>⚠ {KIND_ICON[report.kind]} </span>
        {t("alert.at", { kind: t(KIND_KEY[report.kind]), s: place })}
      </p>
      <p className="text-xs text-muted">
        {report.source === "official" ? t("reports.official") : `${t("reports.rider")} · ${n === 1 ? t("reports.oneRider") : t("reports.riders", { n })}`} · {mins < 1 ? t("reports.justNow") : t("reports.ago", { n: mins })}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {onReplan && (
          <button onClick={onReplan} className="rounded-lg bg-ink px-2.5 py-1 text-xs font-medium text-paper dark:bg-paper dark:text-ink">
            {t("alert.replan")}
          </button>
        )}
        {report.source === "rider" && (
          <>
            <button onClick={() => onVote("still")} className="rounded-lg border border-line px-2.5 py-1 text-xs dark:border-white/10">
              {t("reports.still")}
            </button>
            <button onClick={() => onVote("cleared")} className="rounded-lg border border-line px-2.5 py-1 text-xs dark:border-white/10">
              {t("reports.cleared")}
            </button>
          </>
        )}
        <button onClick={onDismiss} className="ml-auto rounded-lg px-2 py-1 text-xs text-muted">
          {t("alert.dismiss")}
        </button>
      </div>
    </div>
  );
}
