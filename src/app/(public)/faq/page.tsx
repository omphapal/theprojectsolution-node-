import Link from "next/link";
import FaqList from "@/components/ui/Faq";
import { Breadcrumbs, JsonLd, PageHero } from "@/components/ui/Bits";
import { listFaqs } from "@/lib/api/services";
import { faqJsonLd, meta } from "@/lib/seo";
import { whatsappLink } from "@/lib/site";

export const metadata = meta({ title: "Frequently Asked Questions", description: "Answers about projects, customisation, source code, reports and hardware projects.", path: "/faq" });

export default async function Faq() {
  const r = await listFaqs();
  const faqs = r.ok ? r.data : [];
  return (
    <>
      <Breadcrumbs items={[{ name: "FAQ", path: "/faq" }]} />
      <PageHero eyebrow="FAQ" title="Questions students ask." />
      <div className="container-x max-w-4xl pb-12">
        {faqs.length ? (<><FaqList faqs={faqs} /><JsonLd data={faqJsonLd(faqs)} /></>) : (
          <div className="rounded-2xl border border-dashed border-line-strong bg-card p-8">
            <p className="font-display text-xl font-semibold">{r.ok ? "Answers are being written." : "Answers couldn't be loaded right now."}</p>
            <p className="mt-2 text-ink-2">Most questions are answered on project pages and in the Learning Hub — or just ask us.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/learn" className="btn btn-ghost btn-sm">Learning Hub</Link>
              <a href={whatsappLink("Hi, I have a question about final year projects.")} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-sm">Ask on WhatsApp</a>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
