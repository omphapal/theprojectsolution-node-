import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import WhatsAppButton from "@/components/layout/WhatsAppButton";
import { WhatsAppProvider } from "@/components/whatsapp/WhatsApp";
import { Spotlight } from "@/components/fx/Interactions";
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
    <WhatsAppProvider number={settings?.whatsapp}>
      <Header searchIndex={buildSearchIndex(catalogue.items)} />
      {/* Header floats over content; pages start below it unless they opt into a full-bleed hero. */}
      <main id="main" tabIndex={-1} className="pt-[var(--header-h)] outline-none">{children}</main>
      <Footer settings={settings} />
      {/* Keeps the last content clear of the mobile contact bar. */}
      <div className="h-20 md:hidden" aria-hidden />
      <WhatsAppButton titles={titles} phone={settings?.phone} />
      <Spotlight />
      <JsonLd data={orgJsonLd({ email: settings?.email ?? CONTACT.email, phone: settings?.phone ?? CONTACT.phone })} />
    </WhatsAppProvider>
  );
}
