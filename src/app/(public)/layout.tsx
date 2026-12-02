import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import WhatsAppButton from "@/components/layout/WhatsAppButton";
import { JsonLd } from "@/components/ui/Bits";
import { getSiteSettings } from "@/lib/api/services";
import { getCatalogue } from "@/lib/projects-data";
import { buildSearchIndex } from "@/lib/search-index";
import { orgJsonLd } from "@/lib/seo";
import { CONTACT } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settingsR, catalogue] = await Promise.all([getSiteSettings(), getCatalogue()]);
  const settings = settingsR.ok ? settingsR.data : undefined;
  const titles = Object.fromEntries(catalogue.items.map((p) => [p.slug, p.title]));
  return (
    <>
      <Header searchIndex={buildSearchIndex(catalogue.items)} />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer settings={settings} />
      <WhatsAppButton phone={settings?.whatsapp} titles={titles} />
      <JsonLd data={orgJsonLd({ email: settings?.email ?? CONTACT.email, phone: settings?.phone ?? CONTACT.phone })} />
    </>
  );
}
