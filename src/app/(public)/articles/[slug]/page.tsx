import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Photo from "@/components/ui/Photo";
import { Breadcrumbs, JsonLd, Unavailable } from "@/components/ui/Bits";
import { getArticle } from "@/lib/api/services";
import { meta } from "@/lib/seo";
import { abs, SITE } from "@/lib/site";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await getArticle((await params).slug);
  return r.ok ? meta({ title: r.data.title, description: r.data.excerpt ?? r.data.title, path: `/articles/${r.data.slug}`, image: r.data.imageUrl }) : { title: "Article", robots: { index: false } };
}

export default async function Article({ params }: P) {
  const { slug } = await params;
  const r = await getArticle(slug);
  if (!r.ok) { if (r.status === 404) notFound(); return <div className="container-x py-24"><Unavailable what="This article" /></div>; }
  const a = r.data;
  return (
    <>
      <Breadcrumbs items={[{ name: "Knowledge Centre", path: "/knowledge" }, { name: a.title, path: `/articles/${a.slug}` }]} />
      <article className="container-x max-w-3xl py-10">
        <h1 className="h2 !text-[clamp(2rem,4.5vw,3.4rem)]">{a.title}</h1>
        <p className="mt-4 text-sm text-slate-soft">{a.author ? `By ${a.author} · ` : ""}{a.publishedAt && <time dateTime={a.publishedAt}>{new Date(a.publishedAt).toLocaleDateString("en-IN", { dateStyle: "long" })}</time>}{a.updatedAt && a.updatedAt !== a.publishedAt && <> · Updated <time dateTime={a.updatedAt}>{new Date(a.updatedAt).toLocaleDateString("en-IN", { dateStyle: "long" })}</time></>}</p>
        {a.imageUrl && <Photo src={a.imageUrl} alt={a.title} ratio="aspect-[16/9]" className="mt-8 rounded-2xl" eager />}
        <div className="mt-8 space-y-5 text-lg leading-relaxed">{(a.body ?? "").split(/\n{2,}/).map((p, i) => (p.startsWith("## ") ? <h2 key={i} className="pt-4 text-2xl">{p.slice(3)}</h2> : <p key={i}>{p}</p>))}</div>
      </article>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: a.title, ...(a.author ? { author: { "@type": "Person", name: a.author } } : {}), datePublished: a.publishedAt, dateModified: a.updatedAt ?? a.publishedAt, mainEntityOfPage: abs(`/articles/${a.slug}`), publisher: { "@type": "Organization", name: SITE.name } }} />
    </>
  );
}
