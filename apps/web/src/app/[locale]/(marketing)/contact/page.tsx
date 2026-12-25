import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { CONTACT_EMAIL, REPO_URL } from "@/lib/site";
import { pageMetadata } from "@/lib/metadata";
import { Link } from "@/i18n/navigation";
import { PageHead } from "@/components/observatory/page-head";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages" });
  return pageMetadata({ locale, path: "/contact", title: t("contact.title"), description: t("contact.description") });
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Contact />;
}

const actionClass = "link inline-flex min-h-8 items-center gap-1.5 text-base font-medium [&_svg]:size-4 [&_svg]:shrink-0";

/** Who to write to, by reason for writing: a ruled list, each line with its own way in. */
function Contact() {
  const t = useTranslations("contact");
  const nav = useTranslations("nav");
  const ways = [
    {
      key: "community",
      action: <Link href="/contribute" className={actionClass}>{t("community.cta")}<ArrowRight aria-hidden="true" strokeWidth={1.5} /></Link>,
    },
    {
      key: "code",
      action: <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className={actionClass}>{t("code.cta")}<ArrowUpRight aria-hidden="true" strokeWidth={1.5} /></a>,
    },
    {
      key: "institutions",
      // a reply time is only promised once there is an address to write to
      action: CONTACT_EMAIL ? (
        <>
          <a href={`mailto:${CONTACT_EMAIL}`} className={actionClass}>{CONTACT_EMAIL}</a>
          <span className="block text-md text-muted-foreground">{t("response")}</span>
        </>
      ) : (
        <span className="text-base leading-[1.6] text-ink-2">{t("emailSoon")}</span>
      ),
    },
  ] as const;
  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4 max-md:pb-14">
      <PageHead crumbs={[{ label: nav("contact") }]} title={t("title")} lede={t("lede")} />
      <div className="max-w-[980px] border-t-2 border-foreground">
        {ways.map(({ key, action }) => (
          <section key={key} className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-1.5 border-b border-border py-6 md:grid-cols-[260px_minmax(0,1fr)]">
            <h2 className="text-lg font-bold leading-[1.35]">{t(`${key}.title`)}</h2>
            <div className="min-w-0">
              <p className="text-base leading-[1.6] text-ink-2">{t(`${key}.text`)}</p>
              <p className="mt-2">{action}</p>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
