import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import Chatbot from "@/components/layout/Chatbot";
import WhatsAppButton from "@/components/layout/WhatsAppButton";
import { JsonLd } from "@/components/ui/Bits";
import { getSiteSettings, listBranches, listDomains, listTechnologies } from "@/lib/api/services";
import { orgJsonLd } from "@/lib/seo";
import { slugify } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [d, b, t, s] = await Promise.all([listDomains(), listBranches(), listTechnologies(), getSiteSettings()]);
  const domains = d.ok ? d.data : [];
  const branches = b.ok ? b.data : [];
  const technologies = t.ok ? t.data.map((item) => ({ name: item.name, slug: item.slug || slugify(item.name) })) : [];
  const settings = s.ok ? s.data : undefined;
  return (
    <>
      <Header domains={domains.map(({ name, slug }) => ({ name, slug }))} branches={branches.map(({ name, slug }) => ({ name, slug }))} technologies={technologies} />
      <main id="main">{children}</main>
      <Footer settings={settings} domains={domains} branches={branches} />
      <Chatbot />
      <WhatsAppButton phone={settings?.whatsapp} />
      <JsonLd data={orgJsonLd({ email: settings?.email, phone: settings?.phone })} />
    </>
  );
}
