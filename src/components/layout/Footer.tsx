import Link from "next/link";
import Image from "next/image";
import { SERVICES } from "@/lib/site";
import type { SiteSettings, Taxonomy } from "@/lib/api/types";

export default function Footer({ settings, domains, branches }: { settings?: SiteSettings; domains: Taxonomy[]; branches: Taxonomy[] }) {
  const wa = settings?.whatsapp?.replace(/\D/g, "");
  return (
    <footer className="on-dark mt-24 bg-navy text-white">
      <div className="border-b border-white/15 bg-[radial-gradient(ellipse_at_88%_18%,rgba(121,88,255,.28),transparent_34%),linear-gradient(110deg,#211026,#32163c)]">
        <div className="container-x flex flex-col gap-7 py-12 sm:flex-row sm:items-end sm:justify-between md:py-16">
          <div>
            <p className="eyebrow !text-brand-lilac">Your next step</p>
            <h2 className="mt-3 max-w-2xl text-3xl leading-tight tracking-tight sm:text-4xl md:text-5xl">Let&rsquo;s make your project direction clear.</h2>
          </div>
          <Link href="/custom-project" className="btn shrink-0 bg-white text-ink hover:bg-brand-lilac">Share Your Idea <span aria-hidden>↗</span></Link>
        </div>
      </div>
      <div className="container-x grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <div className="flex items-center gap-3">
            <span className="brand-logo-surface rounded-xl px-2 py-1.5">
              <Image src="/brand/project-solution-logo.jpeg" alt="Project Solution" width={374} height={218} className="h-auto w-40" />
            </span>
          </div>
          <p className="mt-3 max-w-xs leading-relaxed text-white/65">{settings?.tagline ?? "Engineering projects, technical guidance and academic project support."}</p>
          <ul className="mt-6 space-y-1.5 text-white/80">
            {settings?.email && <li><a className="hover:underline" href={`mailto:${settings.email}`}>{settings.email}</a></li>}
            {settings?.phone && <li><a className="hover:underline" href={`tel:${settings.phone}`}>{settings.phone}</a></li>}
            {wa && <li><a className="hover:underline" href={`https://wa.me/${wa}`} rel="noopener noreferrer" target="_blank">WhatsApp</a></li>}
            {settings?.address && <li className="text-white/60">{settings.address}</li>}
          </ul>
        </div>
        <FooterCol title="Domains" links={domains.slice(0, 8).map((d) => [d.name, `/domains/${d.slug}`])} all="/domains" />
        <FooterCol title="Branches" links={branches.slice(0, 8).map((b) => [b.name, `/branches/${b.slug}`])} all="/branches" />
        <FooterCol title="Services" links={SERVICES.slice(0, 6).map((s) => [s.title, `/services/${s.slug}`])} all="/services" />
        <FooterCol title="Resources" links={[["Resource Centre", "/resources"], ["Project Topic Bank", "/project-topics"], ["Knowledge Articles", "/knowledge"], ["FAQ", "/faq"], ["Engineering Showcase", "/showcase"]]} />
      </div>
      <div className="border-t border-white/15">
        <div className="container-x flex flex-col gap-3 py-6 text-sm text-white/55 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} The Project Solution. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li><Link href="/privacy-policy" className="hover:text-white">Privacy Policy</Link></li>
            <li><Link href="/terms" className="hover:text-white">Terms</Link></li>
            <li><Link href="/cookie-policy" className="hover:text-white">Cookies</Link></li>
            {settings?.social?.map((s) => (
              <li key={s.url}><a href={s.url} rel="noopener noreferrer" target="_blank" className="hover:text-white">{s.label}</a></li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links, all }: { title: string; links: string[][]; all?: string }) {
  return (
    <nav aria-label={title} className="md:col-span-2">
      <p className="eyebrow mb-4 !text-white/50">{title}</p>
      <ul className="space-y-2.5 text-[0.95rem]">
        {links.map(([l, h]) => (<li key={h}><Link href={h} className="text-white/80 hover:text-white">{l}</Link></li>))}
        {all && <li><Link href={all} className="text-signal">View all</Link></li>}
      </ul>
    </nav>
  );
}
