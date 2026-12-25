import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { localePath } from "@/lib/site";

/** Title, description and addresses of one page. `path` is the address without the language
 *  prefix ("/observatory/studies"). Without it a page would inherit the home page's canonical
 *  address and title. */
export function pageMetadata({ locale, path, title, description }: { locale: string; path: string; title: string; description?: string }): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: localePath(locale, path),
      languages: Object.fromEntries(routing.locales.map((l) => [l, localePath(l, path)])),
    },
    openGraph: {
      type: "website", siteName: "EnerMod Africa", locale: locale === "fr" ? "fr_FR" : "en_GB",
      title, description, url: localePath(locale, path),
      images: [{ url: "/brand/aisesa_logo.png", width: 800, height: 400, alt: "EnerMod Africa" }],
    },
  };
}

/** No canonical address: a page would otherwise inherit the home page's. */
const NO_ADDRESS = { canonical: null, languages: {} };

/** Title of a page meant for one person (account, sign-in, curation), kept out of search engines. */
export const privateMetadata = (title: string): Metadata => ({ title, robots: { index: false, follow: false }, alternates: NO_ADDRESS });

/** Title of an address that leads nowhere (an unknown page, study, tool or country). */
export async function notFoundMetadata(locale: string): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "notFound" });
  return { title: t("title").replace(/\.$/, ""), description: t("lede"), alternates: NO_ADDRESS };
}
