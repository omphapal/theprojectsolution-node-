import Image from "next/image";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import EnquiryForm from "@/components/forms/EnquiryForm";
import { Breadcrumbs } from "@/components/ui/Bits";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { getSiteSettings } from "@/lib/api/services";
import { findLive } from "@/lib/catalogue";
import { BRANCHES, CONTACT, SERVICES } from "@/lib/site";
import { PHOTOS } from "@/data/photos";
import type { WaContext } from "@/lib/whatsapp";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Contact — WhatsApp, Call or Send an Enquiry", description: `WhatsApp or call ${CONTACT.phone}, or send an enquiry about final-year projects. Ravet, Pune. ${CONTACT.hours}.`, path: "/contact" });

export default async function Contact({ searchParams }: { searchParams: Promise<{ project?: string; service?: string }> }) {
  const { project, service } = await searchParams;
  const s = await getSiteSettings();
  const st = s.ok ? s.data : undefined;
  const phone = st?.phone ?? CONTACT.phone;
  const email = st?.email ?? CONTACT.email;
  const projectTitle = project ? findLive(project)?.title ?? project.replaceAll("-", " ") : undefined;
  const serviceTitle = service ? SERVICES.find((x) => x.slug === service)?.title : undefined;
  const about = projectTitle ?? serviceTitle;
  const primary: WaContext = projectTitle ? { kind: "project", title: projectTitle } : serviceTitle ? { kind: "service", title: serviceTitle } : { kind: "general" };

  return (
    <>
      <section className="stage grain on-dark relative -mt-[var(--header-h)] overflow-hidden pt-[var(--header-h)]" aria-labelledby="contact-h">
        <div aria-hidden className="aurora aurora-a right-[-10%] top-[-10%] h-[28rem] w-[28rem] bg-[#22c7e8]/50" />
        <Breadcrumbs dark items={[{ name: "Contact", path: "/contact" }]} />
        <div className="container-x relative z-10 grid gap-10 pb-16 pt-10 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:pb-24">
          <div>
            <p className="t-kicker text-cyan">Contact</p>
            <h1 id="contact-h" className="t-h1 mt-4">Talk to us <span className="text-grad animate">right now.</span></h1>
            <p className="t-lead mt-5 !text-white/85">{about ? `Your message will mention “${about}”. ` : ""}{CONTACT.replyNote} WhatsApp is fastest — your message opens ready to send.</p>
            <div className="mt-8 grid max-w-xl gap-2.5">
              <WhatsAppCTA ctx={primary} label={about ? `Ask about ${about}` : "Help me choose a project"} size="lg" className="!justify-start" />
              <WhatsAppCTA ctx={{ kind: "customise", title: projectTitle }} label="Customise a project for my college" variant="glass" className="!justify-start" />
              <WhatsAppCTA ctx={{ kind: "support" }} label="Documentation, PPT & viva support" variant="glass" className="!justify-start" />
            </div>
          </div>
          <div className="relative hidden aspect-[4/3.2] lg:block">
            <figure className="glass absolute inset-0 !rounded-[30px] p-2 [transform:rotate(2deg)]">
              <div className="relative h-full overflow-hidden rounded-[24px]"><Image src={PHOTOS["college-lab"].src} alt={PHOTOS["college-lab"].alt} fill preload loading="eager" sizes="45vw" className="object-cover" /></div>
            </figure>
            <div className="glass absolute -bottom-6 -left-6 w-72 p-5">
              <ul className="relative z-10 space-y-3 text-sm">
                <li className="flex gap-3"><Phone size={17} className="mt-0.5 shrink-0 text-cyan" aria-hidden /><a className="hover:underline" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>
                <li className="flex gap-3"><Clock size={17} className="mt-0.5 shrink-0 text-cyan" aria-hidden />{CONTACT.hours}</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <div className="container-x relative z-10 -mt-10 grid gap-6 pb-12 lg:grid-cols-[1.5fr_1fr]">
        <section className="glass-light p-6 md:p-8" aria-labelledby="form-h">
          <h2 id="form-h" className="t-h3 relative z-10 mb-1">Prefer a form? Send an enquiry</h2>
          <p className="relative z-10 mb-6 text-sm text-ink-2">We reply on the number or email you give.</p>
          <div className="relative z-10"><EnquiryForm branches={BRANCHES.map((b) => ({ name: b, slug: b }))} projectSlug={project} subject={about} /></div>
        </section>
        <aside className="glass-light h-fit p-6" aria-labelledby="direct-h">
          <h2 id="direct-h" className="t-meta relative z-10 text-muted">Reach us directly</h2>
          <ul className="relative z-10 mt-4 space-y-4">
            <li className="flex gap-3"><Phone size={18} className="mt-0.5 shrink-0 text-violet-ink" aria-hidden /><a className="link" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>
            <li className="flex gap-3"><Mail size={18} className="mt-0.5 shrink-0 text-violet-ink" aria-hidden /><a className="link break-all" href={`mailto:${email}`}>{email}</a></li>
            <li className="flex gap-3"><MapPin size={18} className="mt-0.5 shrink-0 text-violet-ink" aria-hidden /><span>{st?.address ?? CONTACT.address}</span></li>
            <li className="flex gap-3"><Clock size={18} className="mt-0.5 shrink-0 text-violet-ink" aria-hidden /><span>{CONTACT.hours}</span></li>
          </ul>
          <div className="relative z-10 mt-6"><WhatsAppCTA ctx={primary} className="w-full" /></div>
        </aside>
      </div>
    </>
  );
}
