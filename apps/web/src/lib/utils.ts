import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** A path inside the site to continue to after signing in; anything else (another host, the
 *  API, control characters) falls back to the account page. Mirrors safe_next() in the API. */
export function safeNext(value: string | null | undefined, fallback = "/account"): string {
  const p = (value ?? "").trim();
  return /^\/(?!\/)[^\s\\]*$/.test(p) && !p.startsWith("/api") && !/^\/[^?]*:/.test(p) ? p.slice(0, 500) : fallback;
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string | null | undefined, locale = "en"): string {
  if (!iso) return "";
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");
  // day first in both languages: the site is written in British English
  return d.toLocaleDateString(locale === "en" ? "en-GB" : locale, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export function pct(part: number, total: number): number {
  return total ? Math.round((part / total) * 100) : 0;
}
