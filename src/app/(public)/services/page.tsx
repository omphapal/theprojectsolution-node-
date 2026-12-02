import Link from "next/link";
import Image from "next/image";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { PROJECT_SUPPORT, SERVICES } from "@/lib/site";
import { PHOTOS } from "@/data/photos";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Services — Final Year Projects, Documentation, IEEE, Internships",
  description: "Final year projects, mini projects, documentation (report, synopsis, PPT, UML/DFD), IEEE paper support, internships and workshops for engineering and diploma students.",
  path: "/services",
});

const ACCENTS = [
  "bg-[linear-gradient(140deg,#efe7fe,#e7edff)]", "bg-[linear-gradient(140deg,#fdf2d8,#ffe9e7)]", "bg-[linear-gradient(140deg,#dcf6fa,#e7edff)]",
  "bg-[linear-gradient(140deg,#e7edff,#efe7fe)]", "bg-[linear-gradient(140deg,#ffe9e7,#f3e6f4)]", "bg-[linear-gradient(140deg,#ddf6ee,#dcf6fa)]",
];

export default function Services() {
  return (
    <>
      <Breadcrumbs items={[{ name: "Services", path: "/services" }]} />
      <PageHero eyebrow="Services" title="Everything you need to complete your academic project." lead="From choosing a project to presenting it — for BE, BTech, Diploma, BCA and MCA students." />
      <div className="container-x pb-12">
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s, i) => {
            const ctx = s.slug === "documentation" ? { kind: "support" as const } : { kind: "service" as const, title: s.title };
            return (
              <li key={s.slug} className={i === 0 ? "md:col-span-2 lg:col-span-1 lg:row-span-2" : i === SERVICES.length - 1 ? "md:col-span-2 lg:col-span-3" : ""}>
                <article className={`group relative isolate flex h-full flex-col overflow-hidden rounded-[24px] p-6 md:p-8 ${i === 0 ? "stage on-dark" : ACCENTS[i]}`} data-spotlight>
                  {i === 0 && <Image src={PHOTOS["college-lab-2"].src} alt="" fill sizes="(min-width:1024px) 33vw, 100vw" className="-z-10 object-cover opacity-25 mix-blend-luminosity" />}
                  <span className={`t-meta ${i === 0 ? "text-white/75" : "text-ink-2"}`}>{s.forWho}</span>
                  <h2 className={`mt-3 font-display font-bold tracking-tight ${i === 0 ? "text-4xl" : "text-2xl"}`}>
                    <Link href={`/services/${s.slug}`} className="after:absolute after:inset-0 after:content-[''] hover:underline">{s.title}</Link>
                  </h2>
                  <p className={`mt-3 ${i === 0 ? "text-white/85" : "text-ink-2"}`}>{s.summary}</p>
                  {i === 0 && <ul className="mt-6 space-y-2">{s.detail.map((d) => <li key={d} className="flex gap-2.5"><span className="text-cyan" aria-hidden>✓</span>{d}</li>)}</ul>}
                  <div className="relative z-10 mt-auto flex items-center justify-between gap-3 pt-6">
                    <span className={`font-semibold ${i === 0 ? "text-cyan" : "text-violet-ink"}`}>Learn more →</span>
                    <WhatsAppCTA ctx={ctx} variant="icon" />
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
        <section className="glass-light mt-14 grid gap-8 p-6 md:grid-cols-[1fr_2fr] md:p-10" aria-labelledby="every-h">
          <div className="relative z-10">
            <h2 id="every-h" className="t-h2">With every project</h2>
            <div className="mt-6"><WhatsAppCTA ctx={{ kind: "support" }} label="Ask about project support" /></div>
          </div>
          <ul className="relative z-10 grid gap-5 sm:grid-cols-2">{PROJECT_SUPPORT.map((s) => <li key={s.title}><p className="font-display text-lg font-semibold">{s.title}</p><p className="mt-1 text-ink-2">{s.text}</p></li>)}</ul>
        </section>
      </div>
    </>
  );
}
