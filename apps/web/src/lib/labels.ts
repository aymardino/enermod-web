/** Human-readable labels for the harmonised codes of the inventory. The translations live
 *  in messages/<locale>.json under "labels"; unknown codes are humanised (snake_case -> words). */
import { useTranslations } from "next-intl";

export function humanize(v: string | null | undefined): string {
  if (!v) return "";
  return String(v).replace(/_/g, " ").replace(/;/g, " · ").replace(/,/g, " · ").replace(/\s+·\s+/g, " · ").trim();
}

export function useLabel() {
  const t = useTranslations("labels");
  return (group: string, value: string | null | undefined): string => {
    if (value === null || value === undefined || value === "") return t("notAssessed");
    const key = `${group}.${String(value).toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
    return t.has(key) ? t(key) : humanize(String(value));
  };
}

/** Labels of a list of codes ("facility,community") as words: "Facility, community". */
export function useListLabel() {
  const label = useLabel();
  return (group: string, value: string | null | undefined): string => {
    const words = String(value ?? "").split(/[;,]/).map((x) => x.trim()).filter(Boolean).map((x) => label(group, x));
    return words.length ? capitalize(words.map((w, i) => (i ? lowerFirst(w) : w)).join(", ")) : label(group, "");
  };
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Lower-cases the first letter of a word that follows another one; names (Windows, macOS, SDG 7) stay as they are. */
export const lowerFirst = (s: string) => (/^[A-ZÀ-Þ][a-zà-ÿ’ ]/.test(s) && !/^(Windows|Linux|Web|Excel|Agenda|Freemium)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
