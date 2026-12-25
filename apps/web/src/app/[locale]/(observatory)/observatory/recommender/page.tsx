import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/metadata";
import { WithData } from "@/lib/server-data";
import RecommenderView from "./view";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "observatory.recommender" });
  return pageMetadata({ locale, path: "/observatory/recommender", title: t("title"), description: t("lede") });
}

export default async function RecommenderPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return (
    <WithData queries={[{ key: ["reco-options"], path: "/recommend/options" }]}>
      <RecommenderView />
    </WithData>
  );
}
