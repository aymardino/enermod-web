import * as React from "react";
import { useTranslations } from "next-intl";
import { PageBanner, type Crumb } from "@/components/marketing/page-banner";
import { cn } from "@/lib/utils";

/** The observatory's pages, in the order of the header tabs. `key` is the message key under
 *  `nav.obs`; the header, the mobile menu, the footer and the page heads use it. The map is the
 *  observatory's first page; country pages belong to it. */
export const OBSERVATORY_SECTIONS = [
  { key: "map", href: "/observatory" },
  { key: "authors", href: "/observatory/authors" },
  { key: "studies", href: "/observatory/studies" },
  { key: "tools", href: "/observatory/tools" },
  { key: "readiness", href: "/observatory/readiness" },
  { key: "gaps", href: "/observatory/gaps" },
  { key: "recommender", href: "/observatory/recommender" },
] as const;

export type ObservatorySectionKey = (typeof OBSERVATORY_SECTIONS)[number]["key"];

/** Whether a path belongs to an observatory section (the map also owns the country pages). */
export function inSection(pathname: string, href: string): boolean {
  if (href === "/observatory") return pathname === "/observatory" || pathname.startsWith("/observatory/countries") || pathname.startsWith("/observatory/map");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Small label above a page title. */
export function Kicker({ children, className }: { numeral?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <p className={cn("text-md font-medium text-muted-foreground", className)}>{children}</p>;
}

/** Label of an observatory page, from OBSERVATORY_SECTIONS and `nav.obs`. */
export function SectionKicker({ section, className }: { section: ObservatorySectionKey; className?: string }) {
  const t = useTranslations("nav.obs");
  return <Kicker className={className}>{t(section)}</Kicker>;
}

/** Page head: breadcrumb, title and lede on white (no banner, no photo), then `aside` (scope
 *  tabs, actions) at the top of the content. `section` builds the breadcrumb (Observatory › page);
 *  `crumbs` overrides it. Sits inside the page container. */
export function PageHead({ section, kicker, title, lede, side, aside, children, crumbs, long, className }: {
  section?: ObservatorySectionKey;
  kicker?: React.ReactNode;
  /** accepted for older call sites */
  beta?: boolean | string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  /** a control at the right of the title: see PageBanner */
  side?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
  crumbs?: Crumb[];
  /** the title is a whole sentence: see PageBanner */
  long?: boolean;
  /** accepted for older call sites: page heads no longer carry a photo */
  photo?: unknown;
  className?: string;
}) {
  const nav = useTranslations("nav");
  const s = section ? OBSERVATORY_SECTIONS.find((x) => x.key === section) : undefined;
  const trail: Crumb[] | undefined = crumbs ?? (s ? [{ label: nav("observatory"), href: "/observatory" }, { label: nav(`obs.${s.key}`) }] : undefined);
  return (
    <>
      <PageBanner inset long={long} crumbs={trail} eyebrow={kicker} title={title} lede={lede} side={side} className={className}>
        {children}
      </PageBanner>
      {aside ? <div className="mt-7 min-w-0">{aside}</div> : null}
      <div aria-hidden="true" className="h-8 max-md:h-6" />
    </>
  );
}

/** Ruled block: a 2px ink rule, the block title with its actions at the right (under it when there is
 *  no room), a short description. No box, no radius, no shadow. */
export function Block({ title, description, actions, children, className, contentClassName, id, as = "section", titleAs = "h2" }: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  id?: string;
  as?: "section" | "div" | "article";
  titleAs?: "h2" | "h3";
}) {
  const Comp = as;
  const Title = titleAs;
  return (
    <Comp id={id} className={cn("min-w-0 border-t-2 border-foreground pt-4", id && "scroll-mt-16", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          {title && <Title className="min-w-0 text-xl font-bold leading-[1.25]">{title}</Title>}
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      )}
      {description && <p className="mt-1 max-w-[46em] text-md leading-[1.5] text-muted-foreground">{description}</p>}
      {children !== undefined && <div className={cn("mt-4 min-w-0", contentClassName)}>{children}</div>}
    </Comp>
  );
}
