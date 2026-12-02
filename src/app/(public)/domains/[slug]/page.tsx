import type { Metadata } from "next";
import { TaxonomyDetail } from "@/components/projects/TaxonomyPages";
import { E } from "@/lib/api/endpoints";
import { listDomains } from "@/lib/api/services";
import { meta } from "@/lib/seo";

const kind = { base: "domains", path: E.domains, label: "Domains", filter: "category" } as const;
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await listDomains();
  const d = r.ok ? r.data.find((x) => x.slug === slug) : undefined;
  return meta({ title: d ? `${d.name} Projects` : "Domain", description: d?.description ?? `Browse published ${slug.replace(/-/g, " ")} projects.`, path: `/domains/${slug}`, noindex: r.ok && !d });
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (await TaxonomyDetail({ kind, slug })).node;
}
