import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

/** Any address no other route matches: the site's 404 page, in the visitor's language and inside
 *  the site's own header and footer, instead of the framework's bare one. */
export default async function UnknownPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  notFound();
}
