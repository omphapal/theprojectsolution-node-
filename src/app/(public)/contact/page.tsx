import { Clock, Mail, MapPin, Phone } from "lucide-react";
import EnquiryForm from "@/components/forms/EnquiryForm";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { getSiteSettings } from "@/lib/api/services";
import { findLive } from "@/lib/catalogue";
import { BRANCHES, CONTACT, SERVICES, whatsappLink } from "@/lib/site";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Contact — Enquire About a Project", description: `Call ${CONTACT.phone}, WhatsApp us or send an enquiry about final-year projects. Ravet, Pune. ${CONTACT.hours}.`, path: "/contact" });

export default async function Contact({ searchParams }: { searchParams: Promise<{ project?: string; service?: string }> }) {
  const { project, service } = await searchParams;
  const s = await getSiteSettings();
  const st = s.ok ? s.data : undefined;
  const phone = st?.phone ?? CONTACT.phone;
  const email = st?.email ?? CONTACT.email;
  const wa = st?.whatsapp?.replace(/\D/g, "") || CONTACT.whatsapp;
  const projectTitle = project ? findLive(project)?.title ?? project.replaceAll("-", " ") : undefined;
  const serviceTitle = service ? SERVICES.find((x) => x.slug === service)?.title : undefined;
  const about = projectTitle ?? serviceTitle;
  const waMsg = about ? `Hi, I want details about ${about}` : "Hi The Project Solution, I want details about final year projects.";

  return (
    <>
      <Breadcrumbs items={[{ name: "Contact", path: "/contact" }]} />
      <PageHero eyebrow="Contact" title="Tell us what you want to build." lead={about ? `Your enquiry will mention “${about}”. ${CONTACT.replyNote}` : CONTACT.replyNote} />
      <div className="container-x grid gap-10 pb-12 lg:grid-cols-[1.5fr_1fr]">
        <section className="sheet p-6 md:p-8" aria-labelledby="form-h">
          <h2 id="form-h" className="t-h3 mb-6">Send an enquiry</h2>
          <EnquiryForm branches={BRANCHES.map((b) => ({ name: b, slug: b }))} projectSlug={project} subject={about} />
        </section>
        <aside className="space-y-4">
          <a href={whatsappLink(waMsg, wa)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-4 rounded-[18px] bg-[#15803d] p-6 text-white transition-colors hover:bg-[#166534]">
            <span><span className="block font-display text-xl font-semibold">Fastest: WhatsApp</span><span className="text-white">Opens a chat with your message ready.</span></span>
            <span aria-hidden className="text-2xl">→</span>
          </a>
          <div className="sheet p-6">
            <h2 className="t-meta text-muted">Reach us directly</h2>
            <ul className="mt-4 space-y-4">
              <li className="flex gap-3"><Phone size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden /><a className="link" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>
              <li className="flex gap-3"><Mail size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden /><a className="link break-all" href={`mailto:${email}`}>{email}</a></li>
              <li className="flex gap-3"><MapPin size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden /><span>{st?.address ?? CONTACT.address}</span></li>
              <li className="flex gap-3"><Clock size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden /><span>{CONTACT.hours}</span></li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
