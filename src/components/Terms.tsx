"use client";

import { I18nProvider, translate } from "@/i18n";
import type { DictKey } from "@/i18n/en";
import { useLangOnPage } from "./useLangOnPage";

const PARAS: DictKey[] = ["terms.1", "terms.2", "terms.3", "terms.4", "terms.5"];

export function Terms() {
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
        <h1 className="text-3xl font-semibold tracking-tight">{t("terms.title")}</h1>
        <ol className="mt-5 list-decimal space-y-3 pl-5 leading-relaxed">
          {PARAS.map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ol>
      </main>
    </I18nProvider>
  );
}
