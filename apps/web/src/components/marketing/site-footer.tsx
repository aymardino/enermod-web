"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { EnermodWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/language-switch";
import { OBSERVATORY_SECTIONS } from "@/components/observatory/page-head";
import { DOI, KRINEA_URL, REPO_URL } from "@/lib/site";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const WRAP = "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4";

type FooterLink = { key: string; href: string; external?: boolean };
const GROUPS: { key: "explore" | "project" | "data"; links: FooterLink[] }[] = [
  { key: "explore", links: OBSERVATORY_SECTIONS.map((s) => ({ key: `obs.${s.key}`, href: s.href })) },
  { key: "project", links: [
    { key: "about", href: "/about" }, { key: "methodology", href: "/methodology" }, { key: "research", href: "/research" },
    { key: "contribute", href: "/contribute" }, { key: "contact", href: "/contact" }, { key: "github", href: REPO_URL, external: true },
  ] },
  { key: "data", links: [
    { key: "footer.downloadStudies", href: api.url("/export/studies.csv"), external: true },
    { key: "footer.downloadAll", href: api.url("/export/all.zip"), external: true },
    { key: "footer.krinea", href: KRINEA_URL, external: true },
    { key: "footer.privacy", href: "/privacy" }, { key: "footer.legalNotice", href: "/legal" },
  ] },
];

/** How to cite the observatory: the Zenodo reference with its DOI, and a button that copies it. */
function CiteBlock() {
  const t = useTranslations("nav.footer");
  const [copied, setCopied] = useState(false);
  const url = `https://doi.org/${DOI}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${t("citation")} ${url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard unavailable (insecure context, permissions): the reference stays selectable */
    }
  };
  return (
    <section className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
      <div className="min-w-0 max-w-[52em]">
        <h2 className="text-lg font-bold text-foreground">{t("cite")}</h2>
        <p className="mt-1.5 text-md leading-[1.55] text-ink-2">
          {t("citation")}{" "}
          <a href={url} target="_blank" rel="noreferrer" className="[overflow-wrap:anywhere] text-link underline decoration-rule underline-offset-3 hover:decoration-link">{url}</a>
        </p>
      </div>
      <button type="button" onClick={copy} className="inline-flex h-11 shrink-0 items-center rounded-sm border border-input px-4 text-md font-medium text-foreground hover:bg-white/10">
        {copied ? t("copied") : t("copy")}
      </button>
      <span className="sr-only" aria-live="polite">{copied ? t("copied") : ""}</span>
    </section>
  );
}

/** Footer on deep green (`.on-dark` remaps the tokens): the name and the links, how to cite, then
 *  the licences and the language. The partners are on the home page. */
export function SiteFooter() {
  const t = useTranslations("nav");
  const c = useTranslations("common");
  const year = new Date().getFullYear();
  return (
    <footer className="on-dark bg-background text-foreground">
      <div className={cn(WRAP, "grid grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] gap-x-10 gap-y-8 pb-10 pt-12 max-lg:grid-cols-3 max-md:grid-cols-2 max-md:gap-x-5 max-md:pb-8 max-md:pt-9")}>
        <div className="min-w-0 max-lg:col-span-full">
          <Link href="/" aria-label={t("home")} className="inline-flex max-w-full no-underline">
            <EnermodWordmark size={34} compact inverse />
          </Link>
          <p className="mt-4 max-w-[26em] text-md leading-[1.55] text-ink-2">{c("tagline")}</p>
        </div>
        {GROUPS.map((g) => (
          <div key={g.key} className={cn("min-w-0", g.key === "data" && "max-md:col-span-full")}>
            <h2 className="text-lg font-bold text-foreground">{t(`footer.${g.key}`)}</h2>
            <ul className={cn("mt-2", g.key === "data" && "max-md:grid max-md:grid-cols-2 max-md:gap-x-5")}>
              {g.links.map((l) => {
                const link = "block py-1.5 text-md leading-[1.4] text-ink-2 no-underline hover:text-foreground hover:underline hover:underline-offset-3";
                return (
                  <li key={l.key}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className={link}>{t(l.key)}</a>
                    ) : (
                      <Link href={l.href} className={link}>{t(l.key)}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className={cn(WRAP, "pb-10 pt-8")}>
          <CiteBlock />
          <div className="mt-7 flex flex-wrap items-center justify-between gap-x-10 gap-y-3 text-sm text-muted-foreground">
            <p className="leading-[1.6]">{t("footer.copyright", { year })} · {t("footer.licence")}</p>
            <LanguageSwitch long tone="dark" className="-mx-1" />
          </div>
        </div>
      </div>
    </footer>
  );
}
