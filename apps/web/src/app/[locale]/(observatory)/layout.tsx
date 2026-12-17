import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { LayoutAssistant } from "@/components/assistant/layout-assistant";
import { PageViewTracker } from "@/components/observatory/page-view";

/** Observatory shell: one white header whose tabs are the observatory's pages, then the page. */
export default function ObservatoryLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader variant="observatory" />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
      <LayoutAssistant />
      <PageViewTracker />
    </>
  );
}
