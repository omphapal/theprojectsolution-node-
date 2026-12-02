import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/Bits";
import { PROCESS, SERVICES } from "@/lib/site";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { GUIDES } from "@/lib/guides";
import { meta } from "@/lib/seo";

export function generateStaticParams() { return SERVICES.map((s) => ({ slug: s.slug })); }
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = SERVICES.find((x) => x.slug === slug);
  return s ? meta({ title: s.title, description: s.summary, path: `/services/${s.slug}` }) : {};
}

const GUIDE_FOR: Record<string, string[]> = {
  "final-year-projects": ["choose-a-final-year-project", "viva-preparation"],
  "mini-projects": ["choose-a-final-year-project", "set-up-your-environment"],
  documentation: ["prepare-a-project-report", "create-uml-diagrams", "prepare-project-ppt"],
  "ieee-paper-support": ["write-a-project-abstract", "prepare-a-synopsis"],
  "internship-program": ["git-and-github-basics", "understand-source-code"],
  "workshops-training": ["set-up-your-environment"],
};

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = SERVICES.find((x) => x.slug === slug);
  if (!s) notFound();
  const guides = GUIDES.filter((g) => GUIDE_FOR[s.slug]?.includes(g.slug));
  const others = SERVICES.filter((x) => x.slug !== s.slug);
  return (
    <>
      <Breadcrumbs items={[{ name: "Services", path: "/services" }, { name: s.title, path: `/services/${s.slug}` }]} />
      <header className="container-x pb-12 pt-8">
        <p className="t-meta text-plum">{s.forWho}</p>
        <h1 className="t-h1 mt-4 max-w-3xl">{s.title}</h1>
        <p className="t-lead mt-5">{s.summary}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <WhatsAppCTA ctx={s.slug === "documentation" ? { kind: "support" } : { kind: "service", title: s.title }} label="Ask on WhatsApp" />
          <Link href={`/contact?service=${s.slug}`} className="btn btn-ghost">Send an enquiry</Link>
          {s.slug === "final-year-projects" || s.slug === "mini-projects" ? <Link href="/projects" className="btn btn-ghost">Browse projects</Link> : null}
        </div>
      </header>
      <div className="container-x grid gap-6 pb-12 lg:grid-cols-2">
        <section className="sheet p-6 md:p-8" aria-labelledby="inc-h">
          <h2 id="inc-h" className="t-h3">What&rsquo;s included</h2>
          <ul className="mt-5 space-y-3">{s.detail.map((b) => <li key={b} className="flex gap-3"><Check size={18} className="mt-1 shrink-0 text-plum" aria-hidden />{b}</li>)}</ul>
          <p className="mt-5 text-sm text-muted">Scope and timelines are confirmed when you discuss your requirements.</p>
        </section>
        <section className="sheet p-6 md:p-8" aria-labelledby="how-h">
          <h2 id="how-h" className="t-h3">How it works</h2>
          <ol className="mt-5 space-y-4">{PROCESS.map((p, i) => <li key={p.title} className="flex gap-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-plum font-mono text-sm text-plum">{i + 1}</span><span><span className="block font-semibold">{p.title}</span><span className="text-ink-2">{p.text}</span></span></li>)}</ol>
        </section>
      </div>
      {guides.length > 0 && (
        <section className="container-x pb-12" aria-labelledby="g-h">
          <h2 id="g-h" className="t-meta mb-3 text-muted">Free guides that help</h2>
          <ul className="grid gap-3 md:grid-cols-3">{guides.map((g) => <li key={g.slug}><Link href={`/learn/${g.slug}`} className="sheet lift block p-5"><span className="font-semibold">{g.title}</span><span className="t-meta mt-2 block text-muted">{g.minutes} min read</span></Link></li>)}</ul>
        </section>
      )}
      <section className="container-x pb-6" aria-labelledby="o-h">
        <h2 id="o-h" className="t-meta mb-3 text-muted">Other services</h2>
        <ul className="flex flex-wrap gap-2">{others.map((r) => <li key={r.slug}><Link href={`/services/${r.slug}`} className="chip">{r.title}</Link></li>)}</ul>
      </section>
    </>
  );
}
