import { redirect } from "@/i18n/navigation";

/** The map is now the first page of the observatory: old links to /observatory/map land there. */
export default async function MapPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/observatory", locale });
}
