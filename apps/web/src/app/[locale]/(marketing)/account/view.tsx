"use client";

import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { PageHead } from "@/components/observatory/page-head";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Link, useRouter } from "@/i18n/navigation";
import { api, type Contribution } from "@/lib/api";
import { isCurator, useMe, useSignOut } from "@/lib/auth";
import { formatDate } from "@/lib/utils";

/** The account of the person signed in: what became of each contribution, the password, the way out. */
export function AccountView() {
  const t = useTranslations("account");
  const c = useTranslations("common");
  const nav = useTranslations("nav");
  const router = useRouter();
  const signOut = useSignOut();
  const { data: me, isLoading, isError, refetch } = useMe();
  const list = useQuery<Contribution[]>({ queryKey: ["my-contributions"], queryFn: () => api.get("/contributions/mine"), enabled: !!me });
  // signing out from here leaves for the home page, not for the sign-in form
  const left = useRef(false);

  useEffect(() => {
    if (!isLoading && me === null && !left.current) router.replace("/sign-in?next=/account");
  }, [isLoading, me, router]);

  async function leave() {
    left.current = true;
    await signOut();
    router.push("/");
  }

  const failed = isError || list.isError;
  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] lg:px-12 max-md:px-4 max-md:pb-14">
      <PageHead crumbs={[{ label: t("title") }]} title={t("title")} lede={me ? [me.name, me.organisation, me.email].filter(Boolean).join(", ") : c("loading")} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,860px)_minmax(0,1fr)]">
        <section aria-labelledby="mine" className="min-w-0 border-t-2 border-foreground pt-3.5">
          <h2 id="mine" className="text-xl font-bold leading-[1.25]">{t("mine")}</h2>
          {failed ? (
            <p role="alert" className="mt-4 text-md">
              {t("failed")} <button type="button" className="link" onClick={() => { refetch(); list.refetch(); }}>{c("retry")}</button>
            </p>
          ) : !list.data ? (
            <Skeleton className="mt-4 h-24 w-full" />
          ) : !list.data.length ? (
            <p className="mt-3 max-w-[40em] text-base text-ink-2">{t("empty")} <Link href="/contribute" className="link">{t("first")}</Link></p>
          ) : (
            <ul className="mt-3">
              {list.data.map((x) => <Row key={x.id} x={x} />)}
            </ul>
          )}
        </section>

        <section aria-labelledby="settings" className="min-w-0 border-t-2 border-foreground pt-3.5 lg:w-[320px] lg:justify-self-end">
          <h2 id="settings" className="text-xl font-bold leading-[1.25]">{t("settings")}</h2>
          <ul className="mt-3 text-md">
            <li className="border-b border-border"><Link href="/account/password" className="link inline-flex min-h-11 items-center">{t("password")}</Link></li>
            {isCurator(me) && <li className="border-b border-border"><Link href="/admin" className="link inline-flex min-h-11 items-center">{nav("admin")}</Link></li>}
          </ul>
          <Button variant="outline" className="mt-5" onClick={leave} disabled={!me}>{c("signOut")}</Button>
        </section>
      </div>
    </div>
  );
}

/** One contribution: what it was, when it was sent, what the curator decided. */
function Row({ x }: { x: Contribution }) {
  const t = useTranslations("account");
  const locale = useLocale();
  const study = x.created_study_id ?? x.target_study_id;
  const tool = x.target_tool_name || (x.kind === "tool" && x.status === "approved" ? x.title : "");
  const href = study ? `/observatory/studies/${study}` : tool ? `/observatory/tools/${encodeURIComponent(tool)}` : null;
  const title = x.title || x.target_tool_name || (study ? t("study", { id: study }) : t(`kind.${x.kind}`));
  const state = x.status === "approved" || x.status === "rejected" ? x.status : "pending";
  return (
    <li className="grid gap-x-10 gap-y-1.5 border-b border-border py-4 md:grid-cols-[minmax(0,1fr)_260px]">
      <div className="min-w-0">
        <p className="break-words font-semibold">{href ? <Link href={href} className="link">{title}</Link> : title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("sent", { kind: t(`kind.${x.kind}`), date: formatDate(x.created_at, locale) })}</p>
        {x.review_note && <p className="mt-2 max-w-[40em] text-md text-ink-2">{t("note")} {x.review_note}</p>}
      </div>
      <p className="text-md">{t(`state.${state}`, { date: formatDate(x.reviewed_at, locale) })}</p>
    </li>
  );
}
