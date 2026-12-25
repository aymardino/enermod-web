import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/metadata";
import { WithData } from "@/lib/server-data";
import { studyFilters, studyListQuery } from "@/lib/studies-query";
import StudiesView from "./view";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "observatory.studies" });
  return pageMetadata({ locale, path: "/observatory/studies", title: t("title"), description: t("lede") });
}

/** Drawn at each request, because the list depends on the address: a link to the studies of a
 *  country arrives with that list already in its HTML. */
export default async function StudiesPage({ params, searchParams }: Props) {
  setRequestLocale((await params).locale);
  const address = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined) address.append(k, x);
  const list = studyListQuery(address);
  const filters = studyFilters(address);
  const once = address.has("q");
  return (
    <WithData queries={[{ key: ["studies", list], path: `/studies${list}`, once }, { key: ["facets", filters], path: `/studies/facets${filters}`, once }]}>
      <StudiesView />
    </WithData>
  );
}
