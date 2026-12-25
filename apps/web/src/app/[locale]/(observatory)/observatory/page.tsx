import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/metadata";
import { WithData } from "@/lib/server-data";
import MapView from "./view";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "observatory.atlas" });
  return pageMetadata({ locale, path: "/observatory", title: t("title"), description: t("description") });
}

export default async function MapPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return (
    <WithData queries={[{ key: ["overview"], path: "/stats/overview" }, { key: ["countries"], path: "/countries" }, { key: ["facets", ""], path: "/studies/facets" }]}>
      <MapView />
    </WithData>
  );
}
