import Link from "next/link";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { getPage } from "@/lib/api/services";
import { ABOUT, CONTACT, DEGREES, SERVICES } from "@/lib/site";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "About The Project Solution", description: ABOUT.body, path: "/about" });

export default async function AboutPage() {
  // Admin-published copy wins; otherwise the wording published on the live About page.
  const r = await getPage("about");
  const body = r.ok && r.data.body ? r.data.body : null;
  return (
    <>
      <Breadcrumbs items={[{ name: "About", path: "/about" }]} />
      <PageHero eyebrow="About us" title={ABOUT.lead} />
      <div className="container-x grid gap-12 pb-12 lg:grid-cols-[1.4fr_1fr]">
        <div className="max-w-3xl space-y-5 text-lg leading-relaxed text-ink-2">
          {body ? body.split(/\n{2,}/).map((p, i) => (p.startsWith("# ") ? <h2 key={i} className="t-h3 pt-4 text-ink">{p.slice(2)}</h2> : <p key={i}>{p}</p>)) : <p>{ABOUT.body}</p>}
          <h2 className="t-h3 pt-6 text-ink">What we help with</h2>
          <ul className="grid gap-3 sm:grid-cols-2">{SERVICES.map((s) => <li key={s.slug}><Link href={`/services/${s.slug}`} className="sheet lift block p-4"><span className="font-semibold text-ink">{s.title}</span><span className="mt-1 block text-sm">{s.summary}</span></Link></li>)}</ul>
        </div>
        <aside className="space-y-4">
          <div className="night on-dark rounded-[18px] p-6">
            <p className="t-meta text-saffron">Who we work with</p>
            <p className="mt-3 font-display text-2xl font-semibold">{DEGREES.join(" · ")}</p>
            <p className="mt-3 text-white/75">Computer Engineering, IT, AI &amp; DS, E&amp;TC, Electrical and Instrumentation students.</p>
          </div>
          <div className="sheet p-6">
            <p className="t-meta text-muted">Visit us</p>
            <p className="mt-2">{CONTACT.address}</p>
            <p className="mt-2 text-sm text-muted">{CONTACT.hours}</p>
            <Link href="/contact" className="btn btn-primary mt-5 w-full">Contact us</Link>
          </div>
        </aside>
      </div>
    </>
  );
}
