import FaqList from "@/components/ui/Faq";
import { Breadcrumbs, Empty, JsonLd, PageHero, Unavailable } from "@/components/ui/Bits";
import { listFaqs } from "@/lib/api/services";
import { faqJsonLd, meta } from "@/lib/seo";

export const metadata = meta({ title: "Frequently Asked Questions", description: "Answers about supported branches, technologies, customisation, source code, reports and hardware projects.", path: "/faq" });

export default async function Faq() {
  const r = await listFaqs();
  return (
    <>
      <Breadcrumbs items={[{ name: "FAQ", path: "/faq" }]} />
      <PageHero eyebrow="FAQ" title="Questions students ask." />
      <div className="container-x max-w-4xl pb-12">
        {!r.ok ? <Unavailable what="The FAQ" /> : r.data.length === 0 ? <Empty title="FAQs will appear here once they are published." /> : (<><FaqList faqs={r.data} /><JsonLd data={faqJsonLd(r.data)} /></>)}
      </div>
    </>
  );
}
