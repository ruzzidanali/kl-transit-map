"use client";

import { useEffect, useState } from "react";
import { pickLang, type Lang } from "@/i18n/pick";
import { loadSaved, saveSaved } from "@/lib/store";

/** Language for standalone pages: the rider's saved choice, else the browser's. Switching saves it. */
export function useLangOnPage(): [Lang, (l: Lang) => void] {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    const s = loadSaved();
    setLang(pickLang(s.lang, navigator.language || "en"));
    const theme = s.theme ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.dataset.theme = theme;
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return [
    lang,
    (l) => {
      setLang(l);
      const s = loadSaved();
      saveSaved({ ...s, lang: l });
    },
  ];
}
