import Link from "next/link";
import Image from "next/image";
import { Mail, MapPin, Phone, Clock } from "lucide-react";
import { CONTACT, SERVICES, whatsappLink } from "@/lib/site";
import type { SiteSettings } from "@/lib/api/types";

export default function Footer({ settings }: { settings?: SiteSettings }) {
  const phone = settings?.phone ?? CONTACT.phone;
  const email = settings?.email ?? CONTACT.email;
  const address = settings?.address ?? CONTACT.address;
  const wa = settings?.whatsapp?.replace(/\D/g, "") || CONTACT.whatsapp;
  return (
    <footer className="night on-dark mt-24">
      <div className="container-x grid gap-10 border-b border-white/12 py-14 md:grid-cols-[1.3fr_1fr] md:items-end">
        <div>
          <p className="t-meta text-saffron">Final-year project season</p>
          <h2 className="t-h2 mt-3 max-w-xl">Have a topic in mind — or none yet? Either way, talk to us.</h2>
        </div>
        <div className="flex flex-wrap gap-3 md:justify-end">
          <a href={whatsappLink("Hi The Project Solution, I want details about final year projects.", wa)} target="_blank" rel="noopener noreferrer" className="btn btn-wa">Chat on WhatsApp</a>
          <Link href="/custom-project" className="btn btn-ghost">Share your idea</Link>
        </div>
      </div>

      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="inline-flex items-center gap-3" aria-label="The Project Solution — home">
            <Image src="/brand/project-solution-mark.png" alt="" width={44} height={44} className="h-11 w-11 rounded-lg bg-white p-0.5" />
            <span className="font-display text-lg font-bold leading-tight">The Project<br />Solution</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">{settings?.tagline ?? "Helping engineering and diploma students turn ideas into working projects."}</p>
          <ul className="mt-6 space-y-3 text-sm text-white/85">
            <li className="flex gap-3"><Phone size={16} className="mt-0.5 shrink-0 text-saffron" aria-hidden /><a className="hover:underline" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>
            <li className="flex gap-3"><Mail size={16} className="mt-0.5 shrink-0 text-saffron" aria-hidden /><a className="break-all hover:underline" href={`mailto:${email}`}>{email}</a></li>
            <li className="flex gap-3"><MapPin size={16} className="mt-0.5 shrink-0 text-saffron" aria-hidden /><span className="text-white/70">{address}</span></li>
            <li className="flex gap-3"><Clock size={16} className="mt-0.5 shrink-0 text-saffron" aria-hidden /><span className="text-white/70">{CONTACT.hours}</span></li>
          </ul>
        </div>
        <FooterCol title="Explore" links={[["All projects", "/projects"], ["Project Finder", "/finder"], ["Idea Lab", "/project-topics"], ["Compare projects", "/compare"], ["Saved projects", "/shortlist"]]} />
        <FooterCol title="Learn" links={[["Learning Hub", "/learn"], ["Technologies", "/technologies"], ["Preparation checklist", "/checklist"], ["Viva questions", "/learn/viva-preparation"], ["FAQ", "/faq"]]} />
        <FooterCol title="Services" links={[...SERVICES.map((s) => [s.title, `/services/${s.slug}`] as [string, string]), ["About us", "/about"], ["Contact", "/contact"]]} />
      </div>

      <div className="border-t border-white/12">
        <div className="container-x flex flex-col gap-3 py-6 text-sm text-white/60 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} The Project Solution · BE / BTech / Diploma / MCA / MTech project guidance</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li><Link href="/privacy-policy" className="hover:text-white">Privacy</Link></li>
            <li><Link href="/terms" className="hover:text-white">Terms</Link></li>
            <li><Link href="/cookie-policy" className="hover:text-white">Cookies</Link></li>
            {settings?.social?.map((s) => <li key={s.url}><a href={s.url} rel="noopener noreferrer" target="_blank" className="hover:text-white">{s.label}</a></li>)}
          </ul>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <nav aria-label={title}>
      <p className="t-meta mb-4 text-white/55">{title}</p>
      <ul className="space-y-1">
        {links.map(([l, h]) => <li key={h}><Link href={h} className="inline-flex min-h-9 items-center text-[0.95rem] text-white/85 hover:text-white hover:underline">{l}</Link></li>)}
      </ul>
    </nav>
  );
}
