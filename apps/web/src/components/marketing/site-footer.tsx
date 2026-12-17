"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { EnermodWordmark, PartnerLogos } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/language-switch";
import { DOI, KRINEA_URL, REPO_URL } from "@/lib/site";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type FooterLink = { key: string; href: string; external?: boolean };
const GROUPS: { key: "explore" | "project" | "data"; links: FooterLink[] }[] = [
  { key: "explore", links: [
    { key: "obs.map", href: "/observatory" }, { key: "obs.authors", href: "/observatory/authors" }, { key: "obs.gaps", href: "/observatory/gaps" },
    { key: "obs.readiness", href: "/observatory/readiness" }, { key: "obs.studies", href: "/observatory/studies" },
    { key: "obs.tools", href: "/observatory/tools" }, { key: "obs.recommender", href: "/observatory/recommender" },
  ] },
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
    <div className="mt-6 max-w-[52em] border-l-2 border-rule pl-4">
      <h2 className="text-[17px] font-bold text-foreground">{t("cite")}</h2>
      <p className="mt-1.5 text-[17px] leading-[1.6] text-ink-2">
        {t("citation")}{" "}
        <a href={url} target="_blank" rel="noreferrer" className="[overflow-wrap:anywhere] text-link underline decoration-rule underline-offset-3 hover:decoration-link">{url}</a>
      </p>
      <button type="button" onClick={copy} className="mt-2.5 inline-flex h-9 items-center rounded-sm border border-input px-3.5 text-[16.5px] font-medium text-foreground hover:bg-white/10">
        {copied ? t("copied") : t("copy")}
      </button>
      <span className="sr-only" aria-live="polite">{copied ? t("copied") : ""}</span>
    </div>
  );
}

const linkClass = "block py-1 text-[17px] leading-[1.5] text-ink-2 no-underline hover:text-foreground hover:underline hover:underline-offset-3";

/** Footer on deep green (`.on-dark` remaps the tokens): the link columns, then the institutions,
 *  how to cite, the partner logos on a white plate (they are printed in colour on white), the
 *  licences and the language. */
export function SiteFooter({ wide = false }: { wide?: boolean }) {
  const t = useTranslations("nav");
  const c = useTranslations("common");
  const year = new Date().getFullYear();
  const wrap = wide
    ? "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4"
    : "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4";
  return (
    <footer className="on-dark bg-background text-foreground">
      <div>
        <div className={cn(wrap, "grid grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] gap-10 py-14 max-lg:grid-cols-2 max-md:gap-x-5 max-md:gap-y-9 max-md:py-10")}>
          <div className="min-w-0 max-md:col-span-2">
            <Link href="/" aria-label={t("home")} className="inline-flex max-w-full no-underline">
              <EnermodWordmark size={34} compact inverse />
            </Link>
            <p className="mt-5 max-w-[24em] text-[18px] leading-[1.55] text-ink-2">{c("tagline")}</p>
            <Link href="/contribute" className="mt-6 inline-flex h-11 items-center rounded-sm bg-white px-5 text-[17px] font-medium text-brand-800 no-underline hover:bg-brand-50">
              {t("contribute")}
            </Link>
          </div>
          {GROUPS.map((g) => (
            <div key={g.key} className="min-w-0">
              <h2 className="text-[20px] font-bold text-foreground">{t(`footer.${g.key}`)}</h2>
              <ul className="mt-3.5 space-y-1">
                {g.links.map((l) => (
                  <li key={l.key}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className={linkClass}>{t(l.key)}</a>
                    ) : (
                      <Link href={l.href} className={linkClass}>{t(l.key)}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-border">
        {/* the bottom padding clears the fixed "Ask the observatory" button */}
        <div className={cn(wrap, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-10 gap-y-6 pb-24 pt-10 max-lg:grid-cols-1 max-md:pt-8")}>
          <div className="min-w-0">
            <p className="max-w-[44em] text-[18px] leading-[1.55] text-foreground">{t("footer.institutions")}</p>
            <CiteBlock />
            <p className="mt-4 text-[16px] leading-[1.6] text-muted-foreground">
              {t("footer.copyright", { year })} · {t("footer.licence")}
              <br />
              {t("footer.colophon")}
            </p>
          </div>
          <div className="flex flex-col items-start gap-4 lg:items-end">
            <div className="inline-flex rounded-sm bg-white px-4 py-3">
              <PartnerLogos height={40} />
            </div>
            <LanguageSwitch long tone="dark" className="-mx-1" />
          </div>
        </div>
      </div>
    </footer>
  );
}
