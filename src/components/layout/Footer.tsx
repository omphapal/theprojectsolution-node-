import Link from "next/link";
import Image from "next/image";
import { Mail, MapPin, Phone, Clock } from "lucide-react";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { CONTACT, SERVICES } from "@/lib/site";
import type { SiteSettings } from "@/lib/api/types";
import { CookieSettingsButton } from "@/components/layout/ConsentAndTracking";
import { Reveal } from "@/components/fx/Motion";
import PreFooterCTA from "@/components/layout/PreFooterCTA";

export default function Footer({ settings }: { settings?: SiteSettings }) {
  const phone = settings?.phone ?? CONTACT.phone;
  const email = settings?.email ?? CONTACT.email;
  const address = settings?.address ?? CONTACT.address;
  return (
    <>
      <PreFooterCTA />
      <footer className="stage grain on-dark overflow-hidden">
        {/* Top padding leaves room for the call-to-action panel that overlaps the footer's top edge. */}
        <div className="container-x relative z-10 pt-48 md:pt-56">
          <Reveal className="glass grid gap-8 p-6 sm:p-8 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-10 md:p-10">
            <div className="min-w-0">
              <p className="t-kicker text-white/55">Talk to a project mentor</p>
              <h2 className="t-h2 mt-4 max-w-xl">Have a topic in mind — or none yet? <span className="em">Message us directly.</span></h2>
              <p className="mt-4 max-w-lg text-white/65">{CONTACT.replyNote} Pick what you need and WhatsApp opens with your message ready.</p>
            </div>
            <div className="relative z-10 grid min-w-0 gap-2.5">
              <WhatsAppCTA ctx={{ kind: "general" }} label="Help me choose a project" size="lg" className="tap w-full !justify-start" />
              <WhatsAppCTA ctx={{ kind: "customise" }} label="Customise a project" variant="glass" className="tap w-full !justify-start" />
              <WhatsAppCTA ctx={{ kind: "support" }} label="Documentation, PPT & viva help" variant="glass" className="tap w-full !justify-start" />
            </div>
          </Reveal>
        </div>

        <div className="container-x relative z-10 grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <Reveal className="min-w-0">
            <Link href="/" className="inline-flex items-center gap-3" aria-label="The Project Solution — home">
              <Image src="/brand/project-solution-mark.png" alt="" width={44} height={44} className="h-11 w-11 rounded-full bg-white p-1" />
              <span className="text-lg font-semibold leading-tight tracking-tight">The Project<br /><span className="em text-[1.1em]">Solution</span></span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">{settings?.tagline ?? "Helping engineering and diploma students turn ideas into working projects."}</p>
            {settings?.footerNote && <p className="mt-3 max-w-xs whitespace-pre-line text-sm leading-relaxed text-white/60">{settings.footerNote}</p>}
            {settings?.hours && <p className="mt-3 text-sm text-white/60">{settings.hours}</p>}
            <ul className="mt-6 space-y-3 text-sm text-white/85">
              <li className="flex gap-3"><Phone size={16} className="mt-0.5 shrink-0 text-white/40" aria-hidden /><a className="hover:underline" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>
              <li className="flex min-w-0 gap-3"><Mail size={16} className="mt-0.5 shrink-0 text-white/40" aria-hidden /><a className="min-w-0 break-all hover:underline" href={`mailto:${email}`}>{email}</a></li>
              <li className="flex gap-3"><MapPin size={16} className="mt-0.5 shrink-0 text-white/40" aria-hidden /><span className="text-white/75">{address}</span></li>
              <li className="flex gap-3"><Clock size={16} className="mt-0.5 shrink-0 text-white/40" aria-hidden /><span className="text-white/75">{CONTACT.hours}</span></li>
            </ul>
          </Reveal>
          <FooterCol delay={0.08} title="Explore" links={[["All projects", "/projects"], ["Unlock Projects", "/finder"], ["Customize My Project", "/custom-project"], ["Project ideas", "/projects?kind=topic"], ["Compare projects", "/compare"], ["Saved projects", "/shortlist"]]} />
          <FooterCol delay={0.16} title="Learn" links={[["Learning Hub", "/learn"], ["Technologies", "/technologies"], ["Preparation checklist", "/checklist"], ["Viva questions", "/learn/viva-preparation"], ["FAQ", "/faq"]]} />
          <FooterCol delay={0.24} title="Services" links={[...SERVICES.map((s) => [s.title, `/services/${s.slug}`] as [string, string]), ["About us", "/about"], ["Contact", "/contact"]]} />
        </div>

        {/* Wordmark sized from its container's width (cqi), so it always fits on one line at every screen size. */}
        <div aria-hidden className="container-x relative z-10 select-none">
          <div className="@container">
            <p className="whitespace-nowrap text-[length:12.2cqi] font-medium leading-[0.85] tracking-[-0.06em] text-white/[.07]">The Project <span className="em !text-white/[.09]">Solution</span></p>
          </div>
        </div>
        <div className="relative z-10 border-t border-white/10">
          <div className="container-x flex flex-col gap-3 py-6 text-sm text-white/55 md:flex-row md:items-center md:justify-between">
            <p>© {new Date().getFullYear()} The Project Solution · BE / BTech / Diploma / MCA / MTech project guidance</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              <li><Link href="/credits" className="inline-flex min-h-9 items-center hover:text-white">Image credits</Link></li>
              <li><Link href="/privacy-policy" className="inline-flex min-h-9 items-center hover:text-white">Privacy</Link></li>
              <li><Link href="/terms" className="inline-flex min-h-9 items-center hover:text-white">Terms</Link></li>
              <li><Link href="/cookie-policy" className="inline-flex min-h-9 items-center hover:text-white">Cookies</Link></li>
              <li className="inline-flex min-h-9 items-center"><CookieSettingsButton className="hover:text-white" /></li>
              {settings?.social?.filter((s) => /^https:\/\//i.test(s.url)).map((s) => <li key={s.url}><a href={s.url} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-9 items-center hover:text-white">{s.label}</a></li>)}
            </ul>
          </div>
        </div>
      </footer>
    </>
  );
}

function FooterCol({ title, links, delay }: { title: string; links: [string, string][]; delay: number }) {
  return (
    <Reveal as="nav" delay={delay} aria-label={title} className="min-w-0">
      <p className="t-kicker mb-4 text-white/45">{title}</p>
      <ul className="space-y-1">
        {links.map(([l, h]) => <li key={h}><Link href={h} className="group inline-flex min-h-9 items-center text-[0.95rem] text-white/75 transition-colors hover:text-white"><span className="transition-transform duration-300 group-hover:translate-x-1">{l}</span></Link></li>)}
      </ul>
    </Reveal>
  );
}
