"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Code, Menu } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { EnermodWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/language-switch";
import { OBSERVATORY_SECTIONS, inSection } from "@/components/observatory/page-head";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger, SheetContent, SheetHeader } from "@/components/ui/dialog";
import { isCurator, useMe } from "@/lib/auth";
import { REPO_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/** Kept so existing imports (`@/components/marketing/site-header`) still compile. */
export { LanguageSwitch };

/** Page container: up to 1800px, 48px gutters, 16px on phones. */
const WRAP = "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4";

type NavKey = "observatory" | "research" | "methodology" | "about" | "contribute";
const NAV: { key: NavKey; href: string }[] = [
  { key: "observatory", href: "/observatory" },
  { key: "research", href: "/research" },
  { key: "methodology", href: "/methodology" },
  { key: "about", href: "/about" },
  { key: "contribute", href: "/contribute" },
];
/** Beside the observatory's tabs, the two pages a reader of the data looks for. */
const OBSERVATORY_SIDE: { key: NavKey; href: string }[] = [
  { key: "methodology", href: "/methodology" },
  { key: "contribute", href: "/contribute" },
];

/** "page" on the page itself, "true" anywhere inside its section. */
function currentFor(pathname: string, href: string): "page" | "true" | undefined {
  if (pathname === href) return "page";
  return pathname.startsWith(`${href}/`) ? "true" : undefined;
}

/** Site header: one bar. The lockup, the navigation, EN / FR and the account link.
 *  - on the site: the five sections;
 *  - in the observatory (`variant="observatory"`): its pages as tabs, then Methodology and Contribute;
 *  - on the home page: the same bar on the dark green of the hero.
 *  Below 1024px the navigation moves into the "Menu" sheet. */
export function SiteHeader({ variant = "site" }: { wide?: boolean; variant?: "site" | "observatory" }) {
  const t = useTranslations("nav");
  const c = useTranslations("common");
  const { data: me } = useMe();
  const pathname = usePathname();
  const curator = isCurator(me);
  const dark = variant === "site" && pathname === "/";
  const observatory = variant === "observatory";

  const item = (active: boolean) =>
    cn(
      "inline-flex h-full items-center whitespace-nowrap border-b-2 pt-0.5 text-[16px] no-underline 2xl:text-[16.5px]",
      dark
        ? active ? "border-white font-semibold text-white" : "border-transparent font-medium text-white/85 hover:text-white"
        : active ? "border-primary font-semibold text-foreground" : "border-transparent font-medium text-ink-2 hover:text-foreground",
    );

  return (
    <>
      <a
        href="#main"
        className="fixed left-4 top-2 z-[60] -translate-y-[calc(100%+1rem)] rounded-sm bg-primary px-3 py-2 text-sm font-medium text-primary-foreground no-underline focus:translate-y-0"
      >
        {t("skip")}
      </a>

      <header className={cn("z-40", dark ? "bg-hero text-white" : "sticky top-0 border-b border-border bg-background")}>
        <div className={cn(WRAP, "flex h-[72px] items-stretch justify-between gap-8 max-md:h-16 max-sm:gap-3")}>
          <div className="flex items-stretch gap-8 2xl:gap-10">
            <Link href="/" aria-label={t("home")} className="flex shrink-0 items-center no-underline">
              <EnermodWordmark compact inverse={dark} />
            </Link>
            {observatory && (
              <nav aria-label={t("sections")} className="hidden items-stretch gap-5 xl:flex 2xl:gap-7">
                {OBSERVATORY_SECTIONS.map((s) => {
                  const active = inSection(pathname, s.href);
                  return (
                    <Link key={s.key} href={s.href} aria-current={active ? "page" : undefined} className={item(active)}>
                      {t(`obs.${s.key}`)}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
          <div className="flex flex-none items-stretch gap-7">
            {/* the observatory's seven tabs leave room for these two only on wide screens */}
            <nav aria-label={t("main")} className={cn("hidden items-stretch gap-7", observatory ? "min-[1700px]:flex" : "lg:flex")}>
              {(observatory ? OBSERVATORY_SIDE : NAV).map((n) => {
                const current = currentFor(pathname, n.href);
                return (
                  <Link key={n.key} href={n.href} aria-current={current} className={item(Boolean(current))}>
                    {t(n.key)}
                  </Link>
                );
              })}
            </nav>
            <div className={cn("flex items-center gap-4 text-[16px] max-sm:gap-3", dark ? "text-white" : "text-ink-2")}>
              <span aria-hidden="true" className={cn("hidden h-5 w-px lg:block", dark ? "bg-white/30" : "bg-border")} />
              <LanguageSwitch tone={dark ? "dark" : "light"} />
              {me ? (
                <Link href={curator ? "/admin" : "/contribute"} className={cn("max-w-[11em] truncate font-medium no-underline hover:underline max-md:hidden", dark ? "text-white" : "text-foreground")}>
                  {curator ? t("admin") : me.name || c("account")}
                </Link>
              ) : (
                <Link href="/sign-in" className={cn("whitespace-nowrap font-medium no-underline hover:underline max-md:hidden", dark ? "text-white" : "text-foreground")}>
                  {c("signIn")}
                </Link>
              )}
              <MobileMenu dark={dark} wide={observatory} />
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

/** Mobile menu: a full-height sheet from the top. The sections, the observatory's pages under
 *  "Observatory", then EN / FR, sign in or account, contact and source code. */
function MobileMenu({ dark, wide }: { dark: boolean; wide: boolean }) {
  const t = useTranslations("nav");
  const c = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const { data: me } = useMe();
  // The sheet is open for one page in one language: navigating or switching language closes it.
  const here = `${locale}:${pathname}`;
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === here;
  const close = () => setOpenAt(null);

  return (
    <Dialog open={open} onOpenChange={(v) => setOpenAt(v ? here : null)}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className={cn(wide ? "xl:hidden" : "lg:hidden", dark && "border-white/70 bg-transparent text-white hover:bg-white/10")}>
          <Menu strokeWidth={1.5} aria-hidden="true" />
          {/* on narrow phones the button keeps its icon; the word stays for screen readers */}
          <span className="max-[430px]:sr-only">{t("menu")}</span>
        </Button>
      </DialogTrigger>
      <SheetContent side="top" aria-describedby={undefined}>
        <div className="mx-auto w-full max-w-[1800px] px-4 pb-10 pt-4 md:px-8">
          <SheetHeader title={t("menu")} />
          <nav aria-label={t("main")}>
            <ol>
              {NAV.map((n) => {
                const current = currentFor(pathname, n.href);
                return (
                  <li key={n.key} className="border-b border-border">
                    <Link
                      href={n.href}
                      onClick={close}
                      aria-current={current}
                      className="flex min-h-[52px] items-center text-[18px] font-medium text-foreground no-underline hover:bg-sand-100"
                    >
                      <span className={cn("border-b-2 py-0.5", current ? "border-primary" : "border-transparent")}>{t(n.key)}</span>
                    </Link>
                    {n.key === "observatory" && (
                      <ol className="pb-2 pl-6">
                        {OBSERVATORY_SECTIONS.map((s) => {
                          const active = inSection(pathname, s.href);
                          return (
                            <li key={s.key} className="border-t border-border">
                              <Link
                                href={s.href}
                                onClick={close}
                                aria-current={active ? "page" : undefined}
                                className={cn(
                                  "flex min-h-11 items-center py-2.5 text-[16.5px] font-medium no-underline hover:bg-sand-100 hover:text-foreground",
                                  active ? "text-foreground" : "text-muted-foreground",
                                )}
                              >
                                <span className={cn(active && "underline decoration-primary decoration-2 underline-offset-[6px]")}>{t(`obs.${s.key}`)}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-[16px]">
            <LanguageSwitch />
            {me ? (
              <span className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                <Link href="/contribute" onClick={close} className="link inline-flex min-h-7 max-w-full items-center">
                  <span className="min-w-0 truncate">{me.name || c("account")}</span>
                </Link>
                <Link href="/account/password" onClick={close} className="inline-flex min-h-7 items-center text-muted-foreground no-underline hover:text-foreground">{t("password")}</Link>
              </span>
            ) : (
              <Link href="/sign-in" onClick={close} className="link inline-flex min-h-7 items-center">{c("signIn")}</Link>
            )}
          </div>
          <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border pt-3 text-[16px] text-muted-foreground">
            {isCurator(me) && (
              <li>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/admin" onClick={close}>{t("admin")}</Link>
                </Button>
              </li>
            )}
            <li>
              <Link href="/contact" onClick={close} className="inline-flex min-h-7 items-center no-underline hover:text-foreground">{t("contact")}</Link>
            </li>
            <li>
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-7 items-center gap-1.5 no-underline hover:text-foreground">
                <Code className="size-[15px]" strokeWidth={1.5} aria-hidden="true" />
                {t("sourceCode")}
              </a>
            </li>
          </ul>
        </div>
      </SheetContent>
    </Dialog>
  );
}
