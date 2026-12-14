"use client";

import { useState } from "react";
import { GUIDE } from "@/data/guide";
import { I18nProvider, translate } from "@/i18n";
import type { DictKey } from "@/i18n/en";
import { fmtClock } from "@/lib/drawing";
import { LineBadge } from "./LineBadge";
import { useLangOnPage } from "./useLangOnPage";

type Row = { lineId: string; short: string; color: string; name: string; towards: string; first: number; last: number };

const fmtDate = (iso: string, lang: "ms" | "en") => new Date(`${iso}T00:00:00+08:00`).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

export function Guide({ firstLast }: { firstLast: Row[] }) {
  const [lang, setLang] = useLangOnPage();
  const [path, setPath] = useState<"malaysian" | "visitor">("malaysian");
  const t = (k: DictKey, v?: Record<string, string | number>) => translate(lang, k, v);
  const sections = GUIDE.filter((s) => s.path === "both" || s.path === path);
  return (
    <I18nProvider lang={lang}>
      <main className="mx-auto max-w-2xl px-5 py-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <a href="/" className="text-sm underline underline-offset-2">
            ← {t("guide.back")}
          </a>
          <button onClick={() => setLang(lang === "ms" ? "en" : "ms")} aria-label={t("app.languageLabel")} className="rounded-full border border-line px-3 py-1 text-xs font-semibold dark:border-white/10">
            {lang === "ms" ? "EN" : "BM"}
          </button>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("guide.title")}</h1>
        <p className="mt-2 text-muted">{t("guide.intro")}</p>

        <div role="tablist" className="mt-5 grid grid-cols-2 gap-2">
          {(["malaysian", "visitor"] as const).map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={path === p}
              onClick={() => setPath(p)}
              className={`rounded-2xl border px-4 py-3 text-left font-medium ${path === p ? "border-ink bg-ink text-paper dark:border-paper dark:bg-paper dark:text-ink" : "border-line dark:border-white/10"}`}
            >
              {p === "malaysian" ? `🇲🇾 ${t("guide.malaysian")}` : `🧳 ${t("guide.visitor")}`}
            </button>
          ))}
        </div>

        <div className="mt-8 space-y-8">
          {sections.map((s) => (
            <section key={s.id} aria-labelledby={`h-${s.id}`}>
              <h2 id={`h-${s.id}`} className="text-xl font-semibold">
                {s.title[lang]}
              </h2>
              <div className="mt-2 space-y-2 leading-relaxed">
                {s.body.map((p, i) => (
                  <p key={i}>{p[lang]}</p>
                ))}
              </div>
              {s.id === "tips" && (
                <div className="mt-4">
                  <h3 className="mb-2 text-sm font-medium">{t("guide.firstLast")}</h3>
                  <table className="w-full text-sm">
                    <thead className="text-left text-muted">
                      <tr>
                        <th className="py-1 font-normal">{t("guide.line")}</th>
                        <th className="py-1 font-normal">{t("guide.first")}</th>
                        <th className="py-1 font-normal">{t("guide.last")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {firstLast.map((r) => (
                        <tr key={`${r.lineId}-${r.towards}`} className="border-t border-line dark:border-white/10">
                          <td className="py-1.5">
                            <span className="flex items-center gap-2">
                              <LineBadge line={r} /> {t("guide.towards", { s: r.towards })}
                            </span>
                          </td>
                          <td className="py-1.5 font-mono">{Number.isFinite(r.first) ? fmtClock(r.first) : "–"}</td>
                          <td className="py-1.5 font-mono">{Number.isFinite(r.last) ? fmtClock(r.last) : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-xs text-muted">
                {t("guide.lastChecked", { d: fmtDate(s.lastChecked, lang) })} · {t("guide.sources")}:{" "}
                {s.sources.map((u, i) => (
                  <span key={u}>
                    {i > 0 && ", "}
                    <a href={u} target="_blank" rel="noreferrer" className="underline">
                      {new URL(u).hostname.replace(/^www\./, "")}
                    </a>
                  </span>
                ))}
              </p>
            </section>
          ))}
        </div>
        <p className="mt-10 text-xs text-muted">{t("app.notAffiliated")}</p>
      </main>
    </I18nProvider>
  );
}

