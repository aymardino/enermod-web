import { getTranslations, setRequestLocale } from "next-intl/server";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { PartnerLogos } from "@/components/brand/logo";
import { HomeFigures, HomeMap } from "@/components/observatory/home-live";
import { AISESA_URL, DOI, REPO_URL, SITE_URL, TTI_URL, localePath } from "@/lib/site";
import { PHOTOS, photoAlt, type Photo, type PhotoId } from "@/data/photos";

const WRAP = "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4";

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
      <Home />
    </>
  );
}

/** Three photos from the field, people at work first; each one captioned and credited. */
const FIELD: PhotoId[] = ["solar-technicians", "lake-turkana-wind", "akosombo-dam"];

/** A credited photo: the picture cropped to 3:2, then the place, the author, the licence and the source. */
function FieldPhoto({ id, sizes, priority = false }: { id: PhotoId; sizes: string; priority?: boolean }) {
  const locale = useLocale();
  const p: Photo = PHOTOS[id];
  return (
    <figure className="min-w-0">
      <div className="relative aspect-[3/2] overflow-hidden bg-muted">
        <Image src={p.src} alt={photoAlt(id, locale)} fill sizes={sizes} priority={priority} className="object-cover" style={{ objectPosition: p.position }} />
      </div>
      <figcaption className="mt-2.5 text-[15px] leading-[1.45] text-ink-2">
        {photoAlt(id, locale)}
        <span className="block text-[13.5px] text-muted-foreground">
          {locale === "fr" ? "Photo : " : "Photo: "}
          {p.creator}
          {p.licenseUrl ? (
            <>
              {", "}
              <a href={p.licenseUrl} target="_blank" rel="noreferrer" className="text-muted-foreground underline decoration-1 underline-offset-2 hover:text-foreground">{p.license}</a>
            </>
          ) : (
            `, ${p.license}`
          )}
          {p.source && (
            <>
              {", "}
              <a href={p.source} target="_blank" rel="noreferrer" className="text-muted-foreground underline decoration-1 underline-offset-2 hover:text-foreground">Wikimedia Commons</a>
            </>
          )}
        </span>
      </figcaption>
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
      {/* Hero: the question, three figures, the way in, and the map */}
      <section className="bg-hero text-white">
        <div className={cn(WRAP, "grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] items-center gap-x-16 gap-y-10 pb-16 pt-12 max-lg:grid-cols-1 max-md:pb-12 max-md:pt-8")}>
          <div className="min-w-0">
            <h1 className="max-w-[15em] text-balance text-[42px] font-bold leading-[1.08] tracking-[-0.02em] md:text-[62px]">{t("title")}</h1>
            <p className="mt-6 max-w-[34em] text-[19px] leading-[1.5] text-white/85 md:text-[21px]">{t("lede")}</p>
            <HomeFigures className="mt-10" />
            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
              <Link
                href="/observatory"
                className="inline-flex h-[52px] items-center gap-2.5 bg-white px-6 text-[18px] font-semibold text-hero no-underline hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {t("ctaPrimary")}
                <ArrowRight aria-hidden="true" className="size-5" />
              </Link>
              <Link href="/methodology" className="text-[18px] text-white underline decoration-white/60 decoration-1 underline-offset-[5px] hover:decoration-white hover:decoration-2">
                {t("ctaMethod")}
              </Link>
            </div>
          </div>
          <HomeMap className="mx-auto w-full max-w-[600px] lg:justify-self-end" />
        </div>
      </section>

      {/* Four ways in */}
      <section className="py-16 max-md:py-10">
        <ul className={cn(WRAP, "grid grid-cols-4 gap-x-10 gap-y-9 max-lg:grid-cols-2 max-md:grid-cols-1")}>
          {ENTRIES.map((e) => (
            <li key={e.key} className="border-t-2 border-foreground pt-4">
              <Link href={e.href} className="group block no-underline">
                <span className="flex items-center justify-between gap-3 text-[25px] font-bold leading-tight text-foreground group-hover:text-primary">
                  {t(`entries.${e.key}.title`)}
                  <ArrowRight aria-hidden="true" className="size-[22px] shrink-0 transition-transform group-hover:translate-x-1" />
                </span>
                <span className="mt-2.5 block text-[17.5px] leading-[1.5] text-ink-2">{t(`entries.${e.key}.text`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* From the field: three credited photos */}
      <section className="pb-16 max-md:pb-10">
        <div className={cn(WRAP, "grid grid-cols-3 gap-x-10 gap-y-9 max-lg:grid-cols-2 max-md:grid-cols-1")}>
          {FIELD.map((id, i) => (
            <FieldPhoto key={id} id={id} sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw" priority={i === 0} />
          ))}
        </div>
      </section>

      {/* Partners, with the presentation of this mapping at the AISESA congress */}
      <section className="border-t border-border py-16 max-md:py-10">
        <div className={cn(WRAP, "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-16 gap-y-10 max-lg:grid-cols-1")}>
          <div className="min-w-0">
            <h2 className="text-[25px] font-bold leading-[1.25]">{t("partnersTitle")}</h2>
            <p className="mt-3 max-w-[40em] text-[17.5px] leading-[1.6] text-ink-2">{t("partnersText")}</p>
            <PartnerLogos height={52} className="mt-8 gap-x-10" />
          </div>
          <FieldPhoto id="aisesa-congress-talk" sizes="(min-width: 1024px) 50vw, 100vw" />
        </div>
      </section>
    </>
  );
}
