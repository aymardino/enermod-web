import * as React from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type Crumb = { label: React.ReactNode; href?: string };

/** Kept for call sites that still pass a photo: page heads no longer show one. */
export type BannerImage = { src: string; alt?: string; credit?: string; creditHref?: string; position?: string };

const WRAP = "mx-auto w-full max-w-[1800px] px-6 lg:px-12 max-md:px-4";

/** Page head on white: breadcrumb, small label, large title, lede, optional extra content. The rule
 *  under it is the one that opens the page's content. `inset` is for a head that already sits inside
 *  a page container (it takes the container's width); otherwise it brings its own container. */
export function PageBanner({ crumbs, eyebrow, title, lede, children, inset = false, long = false, className }: {
  crumbs?: Crumb[];
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  children?: React.ReactNode;
  /** accepted for older call sites, not drawn */
  image?: BannerImage;
  photo?: unknown;
  bleed?: boolean;
  wide?: boolean;
  inset?: boolean;
  /** for titles of a whole sentence (a publication): one size down, on a wider line */
  long?: boolean;
  className?: string;
}) {
  const t = useTranslations("nav");
  return (
    <header className={className}>
      <div className={cn(!inset && WRAP, "pb-2 pt-9 max-md:pt-6")}>
        {crumbs && crumbs.length > 0 && (
          <nav aria-label={t("breadcrumb")} className="mb-4">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-md text-muted-foreground">
              {/* a phone has room for the page and its parent: the logo above already leads home */}
              <li className={cn(crumbs.length > 1 && "max-sm:hidden")}><Link href="/" className="underline-offset-3 hover:text-foreground hover:underline">{t("crumbHome")}</Link></li>
              {crumbs.map((c, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span aria-hidden="true" className={cn("text-input", i === 0 && crumbs.length > 1 && "max-sm:hidden")}>/</span>
                  {c.href ? (
                    <Link href={c.href} className="underline-offset-3 hover:text-foreground hover:underline">{c.label}</Link>
                  ) : (
                    <span aria-current="page" className="text-foreground">{c.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {eyebrow && <p className="mb-2 text-md font-medium text-muted-foreground">{eyebrow}</p>}
        <h1 className={cn("text-balance font-bold", long ? "max-w-[34em] text-2xl leading-[1.18] md:text-3xl" : "max-w-[22em] text-3xl leading-[1.1] md:text-4xl")}>{title}</h1>
        {lede && <div className="mt-4 max-w-[46em] text-lg leading-[1.55] text-ink-2 [&_a]:text-link [&_a]:underline">{lede}</div>}
        {children}
      </div>
    </header>
  );
}
