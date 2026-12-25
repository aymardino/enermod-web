import { AFRICA_COUNTRIES } from "@/components/observatory/study-card";

const cache = new Map<string, Intl.DisplayNames | null>();

/** Name of a country (ISO2) in the visitor's language: the inventory's own list for Africa, the
 *  standard region names elsewhere. The server and the browser can carry different versions of
 *  those names, so an element that prints them takes `suppressHydrationWarning`. */
export function regionName(iso2: string, locale: string, fallback = iso2): string {
  const code = iso2.trim().toUpperCase();
  const own = AFRICA_COUNTRIES[code];
  if (own) return locale === "fr" ? own.fr : own.en;
  if (!cache.has(locale)) {
    try {
      cache.set(locale, new Intl.DisplayNames([locale], { type: "region" }));
    } catch {
      cache.set(locale, null);
    }
  }
  try {
    return cache.get(locale)?.of(code) ?? fallback;
  } catch {
    return fallback;
  }
}
