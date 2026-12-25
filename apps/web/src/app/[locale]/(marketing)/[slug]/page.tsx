import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { Markdown, ProseLayout, extractHeadings, splitIntro } from "@/components/marketing/prose";
import { LiveFigures } from "@/components/observatory/live-figures";
import { PrismaDiagram, splitPrisma } from "@/components/marketing/prisma-diagram";
import { notFoundMetadata, pageMetadata } from "@/lib/metadata";

/** Markdown pages, one file per language under content/<locale>/<slug>.md, with the name each one
 *  has in the menus. */
const PAGES = {
  about: "about",
  methodology: "methodology",
  research: "research",
  privacy: "footer.privacy",
  legal: "footer.legalNotice",
} as const;
type Slug = keyof typeof PAGES;
const isPage = (slug: string): slug is Slug => Object.hasOwn(PAGES, slug);

// Unknown slugs are rendered too, so that they get the site's own 404 page (see notFound below).
export const dynamic = "force-static";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => Object.keys(PAGES).map((slug) => ({ locale, slug })));
}

function read(locale: string, slug: Slug): string | null {
  const file = path.join(process.cwd(), "content", locale, `${slug}.md`);
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isPage(slug)) return notFoundMetadata(locale);
  const t = await getTranslations({ locale, namespace: "pages" });
  return pageMetadata({ locale, path: `/${slug}`, title: t(`${slug}.title`), description: t(`${slug}.description`) });
}

export default async function ContentPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isPage(slug)) notFound();
  setRequestLocale(locale);
  const own = read(locale, slug);
  const source = own ?? read("en", slug);
  if (!source) notFound();
  const lang = own ? locale : "en";
  const t = await getTranslations({ locale, namespace: "pages" });
  const nav = await getTranslations({ locale, namespace: "nav" });
  const r = await getTranslations({ locale, namespace: "reading" });

  // What precedes the first h2 is the lede (methodology, research), or a version line in italics
  // (privacy, legal), which then sits under the page description.
  const { intro, body } = splitIntro(source);
  const versionLine = /^\*[^*\n]+\*$/.test(intro);
  const lede = intro && !versionLine ? <Markdown source={intro} locale={lang} /> : <p>{t(`${slug}.description`)}</p>;
  const meta = versionLine ? <Markdown source={intro.replace(/^\*|\*$/g, "")} locale={lang} /> : undefined;
  const headline = r.has(`headline.${slug}`) ? r(`headline.${slug}`) : t(`${slug}.title`);
  const live = slug === "methodology" || slug === "about" || slug === "research";
  // the PRISMA diagram is laid out wider than the text, so the article is cut around it
  const { before, data: prisma, after } = splitPrisma(body);

  return (
    <ProseLayout
      crumb={nav(PAGES[slug])}
      title={headline}
      lede={lede}
      meta={meta}
      toc={extractHeadings(body, lang)}
      tocLabel={r("toc")}
      aside={live ? <LiveFigures /> : undefined}
      figure={prisma ? <PrismaDiagram d={prisma} /> : undefined}
      after={prisma && after.trim() ? <Markdown source={after} locale={lang} /> : undefined}
    >
      <Markdown source={before} locale={lang} />
    </ProseLayout>
  );
}
