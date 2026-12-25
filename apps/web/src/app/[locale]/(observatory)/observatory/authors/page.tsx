import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageMetadata } from "@/lib/metadata";
import { WithData } from "@/lib/server-data";
import AuthorsView from "./view";

export const revalidate = 300;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "observatory.authors" });
  return pageMetadata({ locale, path: "/observatory/authors", title: t("title"), description: t("lede") });
}

export default async function AuthorsPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return (
    <WithData queries={[{ key: ["overview"], path: "/stats/overview" }]}>
      <AuthorsView />
    </WithData>
  );
}
