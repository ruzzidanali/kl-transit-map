"use client";

import { I18nProvider, translate } from "@/i18n";
import type { DictKey } from "@/i18n/en";
import { useLangOnPage } from "./useLangOnPage";

const PARAS: DictKey[] = ["privacy.phone", "privacy.report", "privacy.location", "privacy.push", "privacy.delete", "privacy.notifications"];

export function Privacy() {
  const [lang, setLang] = useLangOnPage();
  const t = (k: DictKey) => translate(lang, k);
  return (
    <I18nProvider lang={lang}>
      <main className="mx-auto max-w-2xl px-5 py-8">
        <div className="mb-6 flex items-center justify-between">
          <a href="/" className="text-sm underline underline-offset-2">
            ← {t("guide.back")}
          </a>
          <button onClick={() => setLang(lang === "ms" ? "en" : "ms")} aria-label={t("app.languageLabel")} className="rounded-full border border-line px-3 py-1 text-xs font-semibold dark:border-white/10">
            {lang === "ms" ? "EN" : "BM"}
          </button>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("privacy.title")}</h1>
        <div className="mt-5 space-y-4 leading-relaxed">
          {PARAS.map((k) => (
            <p key={k}>{t(k)}</p>
          ))}
        </div>
        <p className="mt-6">
          <a href="/can-do" className="underline underline-offset-2">
            {t("canDo.title")} →
          </a>
        </p>
      </main>
    </I18nProvider>
  );
}
