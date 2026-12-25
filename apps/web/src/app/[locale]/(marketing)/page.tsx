import type { Viewport } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { PartnerLogos } from "@/components/brand/logo";
import { HomeFigures, HomeMap } from "@/components/observatory/home-live";
import { WithData } from "@/lib/server-data";
import { AISESA_URL, DOI, REPO_URL, SITE_URL, TTI_URL, localePath } from "@/lib/site";

const WRAP = "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4";

/** Browser bar on phones: the pale green of the hero. */
export const viewport: Viewport = { themeColor: "#eef5f0" };

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const seo = await getTranslations({ locale, namespace: "seo" });
  // structured data for search engines, in the page's language
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "EnerMod Africa Observatory",
    description: seo("description"),
    inLanguage: locale,
    url: SITE_URL + localePath(locale, ""),
    license: "https://creativecommons.org/licenses/by/4.0/",
    identifier: `https://doi.org/${DOI}`,
    publisher: { "@type": "Organization", name: "AISESA", url: AISESA_URL },
    creator: [
      { "@type": "Organization", name: "AISESA", url: AISESA_URL },
      { "@type": "Organization", name: "MINES Paris-PSL", url: TTI_URL },
    ],
    sameAs: [REPO_URL],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <WithData queries={[{ key: ["overview"], path: "/stats/overview" }, { key: ["countries"], path: "/countries" }]}>
        <Home />
      </WithData>
    </>
  );
}

/** The presentation of this mapping at the 3rd AISESA Congress (photo by AISESA). */
function CongressPhoto() {
  const t = useTranslations("home.photo");
  return (
    <figure className="min-w-0">
      <div className="relative aspect-[3/2] overflow-hidden bg-muted">
        <Image src="/images/aisesa-congress-talk.jpg" alt={t("alt")} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover object-[center_30%]" />
      </div>
      <figcaption className="mt-2.5 text-sm leading-[1.45] text-ink-2">{t("caption")}</figcaption>
    </figure>
  );
}

const ENTRIES = [
  { key: "map", href: "/observatory" },
  { key: "authors", href: "/observatory/authors" },
  { key: "studies", href: "/observatory/studies" },
  { key: "tools", href: "/observatory/tools" },
] as const;

function Home() {
  const t = useTranslations("home");
  return (
    <>
      {/* Hero: the question, the size of the inventory, the way in, and the map; no analysis here */}
      <section className="on-hero bg-hero text-foreground">
        <div className={cn(WRAP, "grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] items-center gap-x-16 gap-y-10 pb-16 pt-12 max-lg:grid-cols-1 max-md:pb-12 max-md:pt-8")}>
          <div className="min-w-0">
            <h1 className="max-w-[15em] text-balance text-3xl font-bold tracking-[-0.02em] md:text-5xl">{t("title")}</h1>
            <p className="mt-6 max-w-[34em] text-lg text-ink-2">{t("lede")}</p>
            <HomeFigures className="mt-10" />
            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
              <Link
                href="/observatory"
                className="inline-flex h-[52px] items-center gap-2.5 rounded-sm bg-primary px-6 text-lg font-semibold text-primary-foreground no-underline hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {t("ctaPrimary")}
                <ArrowRight aria-hidden="true" className="size-5" />
              </Link>
              <Link href="/methodology" className="text-lg text-foreground underline decoration-ink-2/60 decoration-1 underline-offset-[5px] hover:decoration-foreground hover:decoration-2">
                {t("ctaMethod")}
              </Link>
            </div>
          </div>
          <HomeMap className="mx-auto w-full max-w-[600px] lg:justify-self-end" />
        </div>
      </section>

      {/* Four ways in, on the hero's pale green under a hairline */}
      <section className="border-t border-border bg-hero py-16 max-md:py-10">
        <ul className={cn(WRAP, "grid grid-cols-4 gap-x-10 gap-y-9 max-lg:grid-cols-2 max-md:grid-cols-1")}>
          {ENTRIES.map((e) => (
            <li key={e.key} className="border-t-2 border-foreground pt-4">
              <Link href={e.href} className="group block no-underline">
                <span className="flex items-center justify-between gap-3 text-2xl font-bold leading-tight text-foreground group-hover:text-primary">
                  {t(`entries.${e.key}.title`)}
                  <ArrowRight aria-hidden="true" className="size-[22px] shrink-0" />
                </span>
                <span className="mt-2.5 block text-base leading-[1.5] text-ink-2">{t(`entries.${e.key}.text`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Partners, with the presentation of this mapping at the AISESA congress */}
      <section className="border-t border-border py-16 max-md:py-10">
        <div className={cn(WRAP, "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-16 gap-y-10 max-lg:grid-cols-1")}>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold leading-[1.25]">{t("partnersTitle")}</h2>
            <p className="mt-3 max-w-[40em] text-base leading-[1.6] text-ink-2">{t("partnersText")}</p>
            <PartnerLogos height={52} className="mt-8 gap-x-10" />
          </div>
          <CongressPhoto />
        </div>
      </section>
    </>
  );
}
