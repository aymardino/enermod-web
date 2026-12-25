import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ToolDetail } from "@/lib/api";
import { notFoundMetadata, pageMetadata } from "@/lib/metadata";
import { WithData, readApi } from "@/lib/server-data";
import ToolView from "./view";

type Props = { params: Promise<{ locale: string; name: string }> };

/** The tool's name from the address ("PSS%2FE" → "PSS/E"); a badly encoded one is kept as it is. */
function nameOf(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
const pathOf = (name: string) => `/tools/${encodeURIComponent(name)}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, name: raw } = await params;
  const name = nameOf(raw);
  const { data: d, status } = await readApi<ToolDetail>(pathOf(name));
  if (status === 404) return notFoundMetadata(locale);
  const t = await getTranslations({ locale, namespace: "observatory.tool" });
  return pageMetadata({
    locale,
    path: `/observatory/tools/${encodeURIComponent(d?.tool_name ?? name)}`,
    title: t("metaTitle", { tool: d?.tool_name ?? name }),
    description: d ? t("metaDescription", { tool: d.tool_name, n: d.n_studies, c: d.countries.length }) : undefined,
  });
}

export default async function ToolPage({ params }: Props) {
  const { locale, name: raw } = await params;
  const name = nameOf(raw);
  setRequestLocale(locale);
  const { status } = await readApi<ToolDetail>(pathOf(name));
  if (status === 404) notFound();
  return (
    <WithData queries={[{ key: ["tool", name], path: pathOf(name) }]}>
      <ToolView name={name} />
    </WithData>
  );
}
