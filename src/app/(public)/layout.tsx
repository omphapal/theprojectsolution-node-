import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import WhatsAppButton from "@/components/layout/WhatsAppButton";
import { WhatsAppProvider } from "@/components/whatsapp/WhatsApp";
import { Spotlight } from "@/components/fx/Interactions";
import { JsonLd } from "@/components/ui/Bits";
import { getSiteContent } from "@/lib/api/services";
import { AnnouncementBar } from "@/components/site/SiteContent";
import { getCatalogueShape, getCounts } from "@/lib/projects-data";
import { CatalogueAccessProvider } from "@/components/access/CatalogueAccess";
import { buildSearchIndex } from "@/lib/search-index";
import { orgJsonLd } from "@/lib/seo";
import { CONTACT } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [site, shape] = await Promise.all([getSiteContent(), getCatalogueShape()]);
  const settings = site.settings;
  const counts = await getCounts(shape.items);
  return (
    <WhatsAppProvider number={settings?.whatsapp}>
    {/* Project names reach the browser only through the visitor's own session once the catalogue is unlocked. */}
    <CatalogueAccessProvider counts={{ total: counts.total, domains: counts.domains }}>
      <Header searchIndex={buildSearchIndex()} />
      {/* Header floats over content; pages start below it unless they opt into a full-bleed hero. */}
      <main id="main" tabIndex={-1} className="pt-[var(--header-h)] outline-none"><AnnouncementBar items={site.announcements} />{children}</main>
      <Footer settings={settings} />
      {/* Keeps the last content clear of the mobile contact bar. */}
      <div className="h-20 md:hidden" aria-hidden />
      <WhatsAppButton phone={settings?.phone} />
      <Spotlight />
      <JsonLd data={orgJsonLd({ email: settings?.email ?? CONTACT.email, phone: settings?.phone ?? CONTACT.phone })} />
    </CatalogueAccessProvider>
    </WhatsAppProvider>
  );
}
