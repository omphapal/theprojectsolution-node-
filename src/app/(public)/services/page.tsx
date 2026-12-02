import Link from "next/link";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { PROJECT_SUPPORT, SERVICES } from "@/lib/site";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Services — Final Year Projects, Documentation, IEEE, Internships",
  description: "Final year projects, mini projects, documentation (report, synopsis, PPT, UML/DFD), IEEE paper support, internships and workshops for engineering and diploma students.",
  path: "/services",
});

const ACCENTS = ["bg-plum-soft", "bg-saffron-soft", "bg-emerald-soft", "bg-cobalt-soft", "bg-coral-soft", "bg-paper-2"];

export default function Services() {
  return (
    <>
      <Breadcrumbs items={[{ name: "Services", path: "/services" }]} />
      <PageHero eyebrow="Services" title="Everything you need to complete your academic project." lead="From choosing a project to presenting it — for BE, BTech, Diploma, BCA and MCA students." />
      <div className="container-x pb-12">
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s, i) => (
            <li key={s.slug} className={i === 0 ? "md:col-span-2 lg:row-span-2 lg:col-span-1" : i === SERVICES.length - 1 ? "md:col-span-2 lg:col-span-3" : ""}>
              <Link href={`/services/${s.slug}`} className={`group flex h-full flex-col rounded-[18px] p-6 transition-transform hover:-translate-y-1 md:p-8 ${ACCENTS[i]}`}>
                <span className="t-meta text-ink-2">{s.forWho}</span>
                <h2 className={`mt-3 font-display font-bold tracking-tight ${i === 0 ? "text-4xl" : "text-2xl"}`}>{s.title}</h2>
                <p className="mt-3 text-ink-2">{s.summary}</p>
                {i === 0 && <ul className="mt-6 space-y-2">{s.detail.map((d) => <li key={d} className="flex gap-2.5"><span className="text-plum" aria-hidden>✓</span>{d}</li>)}</ul>}
                <span className="mt-auto pt-6 font-semibold text-plum group-hover:underline group-hover:underline-offset-4">Learn more →</span>
              </Link>
            </li>
          ))}
        </ul>
        <section className="sheet mt-14 grid gap-8 p-6 md:grid-cols-[1fr_2fr] md:p-10" aria-labelledby="every-h">
          <h2 id="every-h" className="t-h2">With every project</h2>
          <ul className="grid gap-5 sm:grid-cols-2">{PROJECT_SUPPORT.map((s) => <li key={s.title}><p className="font-display text-lg font-semibold">{s.title}</p><p className="mt-1 text-ink-2">{s.text}</p></li>)}</ul>
        </section>
      </div>
    </>
  );
}
