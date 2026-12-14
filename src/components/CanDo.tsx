"use client";

import { CAN, CANNOT } from "@/data/canDo";
import { I18nProvider, translate } from "@/i18n";
import type { Lang } from "@/i18n/pick";
import { useLangOnPage } from "./useLangOnPage";

/** The list itself (also used on its own in tests). */
export function CanDoList({ lang }: { lang: Lang }) {
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-lg font-semibold">{translate(lang, "canDo.can")}</h2>
        <ul className="space-y-2">
          {CAN.map((x) => (
            <li key={x.en} className="flex gap-2">
              <span aria-hidden className="text-green-700 dark:text-green-400">✓</span>
              <span>{x[lang]}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-semibold">{translate(lang, "canDo.cannot")}</h2>
        <ul className="space-y-2">
          {CANNOT.map((x) => (
            <li key={x.en} className="flex gap-2">
              <span aria-hidden className="text-red-700 dark:text-red-400">✗</span>
              <span>{x[lang]}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function CanDo() {
  const [lang, setLang] = useLangOnPage();
  return (
    <I18nProvider lang={lang}>
      <main className="mx-auto max-w-2xl px-5 py-8 leading-relaxed">
        <div className="mb-6 flex items-center justify-between">
          <a href="/" className="text-sm underline underline-offset-2">
            ← {translate(lang, "guide.back")}
          </a>
          <button onClick={() => setLang(lang === "ms" ? "en" : "ms")} aria-label={translate(lang, "app.languageLabel")} className="rounded-full border border-line px-3 py-1 text-xs font-semibold dark:border-white/10">
            {lang === "ms" ? "EN" : "BM"}
          </button>
        </div>
        <h1 className="mb-5 text-3xl font-semibold tracking-tight">{translate(lang, "canDo.title")}</h1>
        <CanDoList lang={lang} />
        <p className="mt-8 text-sm">
          <a href="/privacy" className="underline underline-offset-2">{translate(lang, "settings.privacy")}</a>
          {" · "}
          <a href="/terms" className="underline underline-offset-2">{translate(lang, "footer.terms")}</a>
        </p>
      </main>
    </I18nProvider>
  );
}
