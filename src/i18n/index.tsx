"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { en, type DictKey } from "./en";
import { ms } from "./ms";
import type { Lang } from "./pick";

export { pickLang, type Lang } from "./pick";
export type T = (key: DictKey, vars?: Record<string, string | number>) => string;

const dicts = { en, ms };

/** Fill `{name}` placeholders. */
export function translate(lang: Lang, key: DictKey, vars?: Record<string, string | number>): string {
  const s: string = dicts[lang][key] ?? en[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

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
