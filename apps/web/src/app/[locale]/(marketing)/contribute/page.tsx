import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { ContributionForm } from "@/components/contribute/contribution-form";
import { Link } from "@/i18n/navigation";
import { KRINEA_URL } from "@/lib/site";
import { PageHead } from "@/components/observatory/page-head";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages" });
  return pageMetadata({ locale, path: "/contribute", title: t("contribute.title"), description: t("contribute.description") });
}

export default async function ContributePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ kind?: string; study?: string; tool?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const kind = sp.kind === "correction" || sp.kind === "tool" ? sp.kind : "study";
  return <Contribute kind={kind} study={sp.study ? Number(sp.study) : undefined} tool={sp.tool} />;
}

/** A ruled note in the side column: 2px ink rule, title. */
function SideNote({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 border-t-2 border-foreground pt-3.5 text-md text-ink-2">
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Contribute({ kind, study, tool }: { kind: "study" | "correction" | "tool"; study?: number; tool?: string }) {
  const t = useTranslations("contribute");
  const nav = useTranslations("nav");
  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4 max-md:pb-14">
      <PageHead crumbs={[{ label: nav("contribute") }]} title={t("title")} lede={t("lede")} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,760px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <ContributionForm key={`${kind}-${study ?? ""}-${tool ?? ""}`} initialKind={kind} targetStudyId={study} targetToolName={tool} />
        </div>
        <aside className="min-w-0 space-y-10 lg:max-w-[400px] lg:justify-self-end">
          <SideNote title={t("how.title")}>
            <ol className="list-decimal space-y-2.5 pl-[1.3em]">{(["s1", "s2", "s3"] as const).map((k) => <li key={k} className="pl-1">{t(`how.${k}`)}</li>)}</ol>
          </SideNote>
          <SideNote title={t("criteria.title")}>
            <ul className="list-disc space-y-2.5 pl-[1.3em]">{(["c1", "c2", "c3", "c4"] as const).map((k) => <li key={k} className="pl-1">{t(`criteria.${k}`)}</li>)}</ul>
            <p className="mt-3"><Link href="/methodology" className="link py-1">{t("criteria.more")}</Link></p>
          </SideNote>
          <SideNote title={t("bulk.title")}>
            <p>{t("bulk.text")} <a href={KRINEA_URL} target="_blank" rel="noreferrer" className="link">Krinea</a>.</p>
          </SideNote>
        </aside>
      </div>
    </div>
  );
}
