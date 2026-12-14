export type Lang = "ms" | "en";
/** Saved choice first, then the browser's language, then English. */
export function pickLang(saved: Lang | null, navigatorLang: string): Lang {
  if (saved) return saved;
  return navigatorLang.toLowerCase().startsWith("ms") ? "ms" : "en";
}
