import Link from "next/link";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import { listTechnologies } from "@/lib/api/services";
import { meta, } from "@/lib/seo";
import { slugify } from "@/lib/site";

export const metadata = meta({ title: "Project Technologies", description: "Explore technologies attached to published engineering project records.", path: "/technologies" });

export default async function TechnologiesPage() {
  const result = await listTechnologies();
  return (
    <>
      <Breadcrumbs items={[{ name: "Technologies", path: "/technologies" }]} />
      <PageHero eyebrow="Technology explorer" title="Browse the tools used in published projects." lead="Technology names come from The Project Solution's published project taxonomy. Open a technology to see project records tagged with it." />
      <section className="container-x pb-16" aria-label="Published project technologies">
        {!result.ok ? <Unavailable what="Project technologies" /> : result.data.length === 0 ? <Empty title="No technologies have been published yet." /> : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {result.data.map((item) => {
              const slug = item.slug || slugify(item.name);
              return <li key={slug}><Link href={`/technologies/${slug}`} className="group flex min-h-16 items-center justify-between border-b hairline py-4 text-lg transition-colors hover:text-cobalt"><span>{item.name}</span><span aria-hidden className="font-mono text-sm text-slate-soft transition-transform group-hover:translate-x-1">↗</span></Link></li>;
            })}
          </ul>
        )}
      </section>
    </>
  );
}
