"use client";

import { useCallback, useRef, useState } from "react";
import { lineName, useT } from "@/i18n";
import type { DictKey } from "@/i18n/en";
import { roundCoord } from "@/lib/geo";
import type { Network } from "@/lib/network";
import type { ReportsClient } from "@/lib/reports/client";
import { NOTE_MAX, REPORT_KINDS } from "@/lib/reports/rules";
import type { ReportKind } from "@/lib/reports/status";
import { KIND_ICON, KIND_KEY } from "./reportStyle";
import { Turnstile, turnstileOn, type TurnstileHandle } from "./Turnstile";

type Props = { net: Network; stationId: string; deviceId: string; client: ReportsClient; onClose: () => void; onSent?: (id: string) => void };

const ERRORS: Record<number, DictKey> = { 403: "report.far", 429: "report.limit", 503: "reports.unavailable" };

/** Pick what's happening, optionally a line and a note, then send. Location is asked for once, on Send. */
export function ReportSheet({ net, stationId, deviceId, client, onClose, onSent }: Props) {
  const t = useT();
  const station = net.stations.find((s) => s.id === stationId)!;
  const lineIds = [...new Set(station.platforms.map((p) => p.lineId))];
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [lineId, setLineId] = useState<string>(lineIds.length === 1 ? lineIds[0] : "");
  const [note, setNote] = useState("");
  const [token, setToken] = useState<string | undefined>();
  const [state, setState] = useState<{ busy: boolean; msg: DictKey | null; done: boolean }>({ busy: false, msg: null, done: false });
  const onToken = useCallback((tok: string | undefined) => setToken(tok), []);
  const bot = useRef<TurnstileHandle>(null);

  const send = () => {
    if (!kind || state.busy) return;
    if (!navigator.geolocation) return setState({ busy: false, msg: "report.locationDenied", done: false });
    setState({ busy: true, msg: "report.sending", done: false });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await client.create({ stationId, lineId: lineId || null, kind, note: note.trim() || undefined, lat: roundCoord(pos.coords.latitude), lon: roundCoord(pos.coords.longitude), deviceId, turnstileToken: token });
        bot.current?.reset(); // each token works once
        if (res.ok) {
          setState({ busy: false, msg: res.merged ? "report.merged" : "report.sent", done: true });
          if (res.id) onSent?.(res.id);
        } else {
          setState({ busy: false, msg: res.status === 403 && res.error === "bot" ? "report.bot" : ERRORS[res.status] ?? "report.failed", done: false });
        }
      },
      () => setState({ busy: false, msg: "report.locationDenied", done: false }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  return (
    <section aria-label={t("report.title", { s: station.name })} className="space-y-3 rounded-2xl border border-line bg-white/70 p-3.5 dark:border-white/10 dark:bg-white/5">
      <h3 className="font-semibold">{t("report.title", { s: station.name })}</h3>
      {state.done ? (
        <p role="status" className="text-sm">{t(state.msg!)}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            {REPORT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-sm ${kind === k ? "border-ink bg-ink text-paper dark:border-paper dark:bg-paper dark:text-ink" : "border-line dark:border-white/10"}`}
              >
                <span aria-hidden>{KIND_ICON[k]}</span>
                {t(KIND_KEY[k])}
              </button>
            ))}
          </div>
          {lineIds.length > 1 && (
            <label className="block text-sm">
              <span className="text-muted">{t("report.line")}</span>
              <select value={lineId} onChange={(e) => setLineId(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-transparent px-2 py-1.5 dark:border-white/10">
                <option value="">{t("report.anyLine")}</option>
                {lineIds.map((id) => {
                  const l = net.lines.find((x) => x.id === id)!;
                  return (
                    <option key={id} value={id}>
                      {lineName(t, l)}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
          <label className="block text-sm">
            <span className="text-muted">{t("report.note")}</span>
            <textarea value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} rows={2} className="mt-1 w-full resize-none rounded-lg border border-line bg-transparent px-2 py-1.5 dark:border-white/10" />
          </label>
          <Turnstile ref={bot} onToken={onToken} />
          {state.msg && <p role="status" className="text-sm text-muted">{t(state.msg)}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-line px-3 py-2 text-sm dark:border-white/10">
              {t("report.cancel")}
            </button>
            <button type="button" disabled={!kind || state.busy || (turnstileOn() && !token)} onClick={send} className="flex-1 rounded-xl bg-ink px-3 py-2 text-sm font-medium text-paper disabled:opacity-40 dark:bg-paper dark:text-ink">
              {t("report.send")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
