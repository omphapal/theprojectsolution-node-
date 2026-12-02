import Link from "next/link";
import Photo from "@/components/ui/Photo";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { SERVICES } from "@/lib/site";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Project Services", description: "Software, AI/ML, Android, IoT, robotics, documentation and custom project development support for engineering students.", path: "/services" });

export default function Services() {
  return (
    <>
      <Breadcrumbs items={[{ name: "Services", path: "/services" }]} />
      <PageHero eyebrow="Services" title="Technical project support, end to end." lead="Eight areas of engineering support. Each page explains what is covered and how to get started." />
      <div className="container-x space-y-6 pb-12">
        {SERVICES.map((s, i) => (
          <Link key={s.slug} href={`/services/${s.slug}`} className={`group grid overflow-hidden rounded-3xl border hairline bg-ivory md:grid-cols-2 ${i % 2 ? "md:[&>div:first-child]:order-2" : ""}`}>
            <div className="overflow-hidden"><div className="transition-transform duration-700 group-hover:scale-105"><Photo slot={`services/${s.slug}`} alt={s.photo} subject={s.photo} sizes="(min-width:768px) 50vw, 100vw" ratio="aspect-[16/10]" /></div></div>
            <div className="flex flex-col justify-center p-8 md:p-12">
              <span className="font-mono text-xs text-signal">{s.n}</span>
              <h2 className="mt-2 text-3xl">{s.title}</h2>
              <p className="mt-3 text-slate-soft">{s.summary}</p>
              <span className="mt-6 text-sm font-medium text-cobalt">Explore service →</span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
