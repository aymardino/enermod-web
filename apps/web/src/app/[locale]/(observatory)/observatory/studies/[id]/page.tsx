import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Study } from "@/lib/api";
import { notFoundMetadata, pageMetadata } from "@/lib/metadata";
import { WithData, readApi } from "@/lib/server-data";
import StudyView from "./view";

type Props = { params: Promise<{ locale: string; id: string }> };

const pathOf = (id: string) => `/studies/${encodeURIComponent(id)}`;
/** 422: the API refuses an id that is not a number. */
const missing = (status: number) => status === 404 || status === 422;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "observatory.study" });
  const { data: s, status } = await readApi<Study>(pathOf(id));
  if (missing(status)) return notFoundMetadata(locale);
  return pageMetadata({
    locale,
    path: `/observatory/studies/${id}`,
    title: s ? s.full_title || s.model_name : t("metaTitle", { id }),
    description: s ? t("metaDescription", { authors: s.authors, year: String(s.year ?? ""), model: s.model_name }) : undefined,
  });
}

export default async function StudyPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { status } = await readApi<Study>(pathOf(id));
  if (missing(status)) notFound();
  return (
    <WithData queries={[{ key: ["study", id], path: pathOf(id) }]}>
      <StudyView id={id} />
    </WithData>
  );
}
