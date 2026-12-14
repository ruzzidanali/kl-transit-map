"use client";

import { lineName, useT } from "@/i18n";
import type { DictKey } from "@/i18n/en";
import type { Network } from "@/lib/network";
import type { AlertsMode } from "@/lib/push/client";
import type { Saved } from "@/lib/store";

const DEFAULT_QUIET = { from: 23 * 60, to: 6 * 60 };
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

type Props = {
  net: Network;
  saved: Saved;
  mode: AlertsMode;
  busy: boolean;
  message: DictKey | null;
  onTurnOn: () => void;
  onTurnOff: () => void;
  onQuiet: (q: { from: number; to: number } | null) => void;
  onUnfollowStation: (id: string) => void;
  onUnfollowLine: (id: string) => void;
  onClose: () => void;
};

/** Alerts on/off, quiet hours, and what's followed. Permission is only ever asked from the Turn on button. */
export function AlertsSheet({ net, saved, mode, busy, message, onTurnOn, onTurnOff, onQuiet, onUnfollowStation, onUnfollowLine, onClose }: Props) {
  const t = useT();
  const on = !!saved.alerts?.on;
  const quiet = saved.alerts?.quiet ?? null;
  const name = (id: string) => net.stations.find((s) => s.id === id)?.name ?? id;
  const follows = saved.following.stations.length + saved.following.lines.length;
  return (
    <section aria-label={t("alerts.title")} className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">🔔 {t("alerts.title")}</h2>
        <button onClick={onClose} aria-label={t("station.close")} className="rounded-full p-1.5 text-muted hover:bg-ink/5 dark:hover:bg-white/10">
          ✕
        </button>
      </div>
      <p className="text-sm">{t("alerts.intro")}</p>

      {mode === "install-first" && <p className="rounded-xl bg-ink/5 p-3 text-sm dark:bg-white/5">{t("alerts.installFirst")}</p>}
      {mode === "unsupported" && <p className="rounded-xl bg-ink/5 p-3 text-sm dark:bg-white/5">{t("alerts.unsupported")}</p>}
      {mode === "unavailable" && <p className="rounded-xl bg-ink/5 p-3 text-sm dark:bg-white/5">{t("alerts.unavailable")}</p>}
      {mode === "ready" && (
        <div className="space-y-2">
          <p className="text-sm font-medium">{on ? `● ${t("alerts.on")}` : t("alerts.off")}</p>
          <button
            onClick={on ? onTurnOff : onTurnOn}
            disabled={busy}
            className={`w-full rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-50 ${on ? "border border-line dark:border-white/10" : "bg-ink text-paper dark:bg-paper dark:text-ink"}`}
          >
            {on ? t("alerts.turnOff") : t("alerts.turnOn")}
          </button>
          <p className="text-xs text-muted">{t("alerts.privacy")}</p>
        </div>
      )}
      {message && <p role="status" className="text-sm">{t(message)}</p>}

      <div>
        <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("alerts.following")}</h3>
        {follows === 0 ? (
          <p className="text-sm text-muted">{t("alerts.nothing")}</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {saved.following.lines.map((id) => {
              const l = net.lines.find((x) => x.id === id);
              return (
                <li key={`l-${id}`} className="flex items-center rounded-full border border-line text-sm dark:border-white/10">
                  <span className="py-1 pl-3 pr-1">{l ? lineName(t, l) : id}</span>
                  <button onClick={() => onUnfollowLine(id)} aria-label={`${t("alerts.remove")} ${id}`} className="px-2 py-1 text-muted">
                    ×
                  </button>
                </li>
              );
            })}
            {saved.following.stations.map((id) => (
              <li key={`s-${id}`} className="flex items-center rounded-full border border-line text-sm dark:border-white/10">
                <span className="py-1 pl-3 pr-1">{name(id)}</span>
                <button onClick={() => onUnfollowStation(id)} aria-label={`${t("alerts.remove")} ${name(id)}`} className="px-2 py-1 text-muted">
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("alerts.quiet")}</h3>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!quiet} onChange={(e) => onQuiet(e.target.checked ? DEFAULT_QUIET : null)} />
          {quiet ? t("alerts.quietHelp") : t("alerts.quietOff")}
        </label>
        {quiet && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">{t("alerts.from")}</span>
            <input type="time" value={toTime(quiet.from)} onChange={(e) => fromTime(e.target.value) !== null && onQuiet({ ...quiet, from: fromTime(e.target.value)! })} className="rounded-lg border border-line bg-transparent px-2 py-1 dark:border-white/10" aria-label={t("alerts.from")} />
            <span className="text-muted">{t("alerts.to")}</span>
            <input type="time" value={toTime(quiet.to)} onChange={(e) => fromTime(e.target.value) !== null && onQuiet({ ...quiet, to: fromTime(e.target.value)! })} className="rounded-lg border border-line bg-transparent px-2 py-1 dark:border-white/10" aria-label={t("alerts.to")} />
          </div>
        )}
      </div>
    </section>
  );
}
