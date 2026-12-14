import { en, type DictKey } from "./en";
import { ms } from "./ms";
import type { Lang } from "./pick";

const dicts = { en, ms };

/** Fill `{name}` placeholders. Usable on the server (push messages) and in the browser. */
export function translate(lang: Lang, key: DictKey, vars?: Record<string, string | number>): string {
  const s: string = dicts[lang][key] ?? en[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}
