import EnquiryForm from "@/components/forms/EnquiryForm";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { getSiteSettings, listBranches, listDomains } from "@/lib/api/services";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Contact", description: "Send your project enquiry, or reach The Project Solution by email, phone or WhatsApp.", path: "/contact" });

export default async function Contact({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const [b, d, s] = await Promise.all([listBranches(), listDomains(), getSiteSettings()]);
  const st = s.ok ? s.data : undefined;
  const wa = st?.whatsapp?.replace(/\D/g, "");
  return (
    <>
      <Breadcrumbs items={[{ name: "Contact", path: "/contact" }]} />
      <PageHero eyebrow="Contact" title="Tell us what you want to build." lead={project ? `Your enquiry will mention the project “${project}”.` : "Send a brief and we will get back to you."} />
      <div className="container-x grid gap-12 pb-12 lg:grid-cols-[1.4fr_1fr]">
        <EnquiryForm branches={b.ok ? b.data : []} domains={d.ok ? d.data : []} projectSlug={project} />
        <aside className="space-y-4 text-slate-soft">
          <h2 className="text-xl text-ink">Reach us directly</h2>
          {st?.email && <p><a className="underline" href={`mailto:${st.email}`}>{st.email}</a></p>}
          {st?.phone && <p><a className="underline" href={`tel:${st.phone}`}>{st.phone}</a></p>}
          {wa && <p><a className="underline" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></p>}
          {st?.address && <p>{st.address}</p>}
          {!st?.email && !st?.phone && !wa && <p>Contact details will appear here once they are added in the admin settings.</p>}
        </aside>
      </div>
    </>
  );
}
