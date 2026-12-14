"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { en, type DictKey } from "./en";
import type { Lang } from "./pick";
import { translate } from "./translate";

export { pickLang, type Lang } from "./pick";
export { translate } from "./translate";
export type T = (key: DictKey, vars?: Record<string, string | number>) => string;

const Ctx = createContext<Lang>("en");

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang(): Lang {
  return useContext(Ctx);
}

export function useT(): T {
  const lang = useContext(Ctx);
  return useCallback<T>((key, vars) => translate(lang, key, vars), [lang]);
}

/** A line's name in the current language, falling back to the feed's name. */
export function lineName(t: T, line: { id: string; name: string }): string {
  const key = `line.${line.id}` as DictKey;
  return key in en ? t(key) : line.name;
}
