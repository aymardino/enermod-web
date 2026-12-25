import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { CountryDetail } from "@/lib/api";
import { notFoundMetadata, pageMetadata } from "@/lib/metadata";
import { regionName } from "@/lib/region-names";
import { WithData, readApi } from "@/lib/server-data";
import { AFRICA_COUNTRIES } from "@/data/africa-countries";
import CountryView from "./view";

type Props = { params: Promise<{ locale: string; iso: string }>; searchParams: Promise<{ tab?: string | string[] }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale, iso: raw } = await params;
  const iso = raw.toUpperCase();
  const { data: d, status } = await readApi<CountryDetail>(`/countries/${encodeURIComponent(iso)}`);
  if (status === 404) return notFoundMetadata(locale);
  const t = await getTranslations({ locale, namespace: "observatory.country" });
  const name = regionName(iso, locale, d?.country_name);
  return pageMetadata({ locale, path: `/observatory/countries/${iso}`, title: t("metaTitle", { name }), description: d ? t("metaDescription", { name, n: d.n_studies, tools: d.n_tools }) : undefined });
}

export default async function CountryPage({ params, searchParams }: Props) {
  const { locale, iso: raw } = await params;
  const iso = raw.toUpperCase();
  setRequestLocale(locale);
  const path = `/countries/${encodeURIComponent(iso)}`;
  const { status } = await readApi<CountryDetail>(path);
  if (status === 404) notFound();
  const hasMap = !(await searchParams).tab && AFRICA_COUNTRIES[iso];
  return (
    <WithData queries={[{ key: ["country", iso], path }, { key: ["countries"], path: "/countries" }]}>
      {/* the map is a file of its own: its download starts with the page rather than after the scripts */}
      {hasMap && <link rel="preload" as="fetch" crossOrigin="anonymous" href={`/geo/countries/${iso}.json`} />}
      <CountryView key={iso} iso={iso} />
    </WithData>
  );
}
