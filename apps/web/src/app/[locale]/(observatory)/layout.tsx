import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { PageViewTracker } from "@/components/observatory/page-view";

/** Observatory shell: the site header with the observatory's pages as tabs under it, then the page. */
export default function ObservatoryLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader variant="observatory" />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
      <PageViewTracker />
    </>
  );
}
