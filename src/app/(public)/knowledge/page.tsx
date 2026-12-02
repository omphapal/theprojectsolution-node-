import Link from "next/link";
import Photo from "@/components/ui/Photo";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import { listArticles } from "@/lib/api/services";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Published Technical Articles", description: "Read engineering and project articles published by The Project Solution.", path: "/knowledge" });

export default async function Knowledge() {
  const r = await listArticles();
  return (
    <>
      <Breadcrumbs items={[{ name: "Knowledge Centre", path: "/knowledge" }]} />
      <PageHero eyebrow="Knowledge centre" title="Published technical articles." lead="Browse articles made available by The Project Solution. For source-backed topic titles, use the separate project topic bank." />
      <div className="container-x pb-12">
        {!r.ok ? <Unavailable what="Articles" /> : r.data.items.length === 0 ? <Empty title="Articles will appear here once they are published." /> : (
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-3">
            {r.data.items.map((a) => (
              <article key={a.slug}><Link href={`/articles/${a.slug}`} className="group block">{a.imageUrl && <Photo src={a.imageUrl} alt={a.title} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" ratio="aspect-[16/10]" className="rounded-2xl" />}<h2 className={`${a.imageUrl ? "mt-4" : "border-t hairline pt-5"} text-2xl group-hover:underline group-hover:underline-offset-4`}>{a.title}</h2>{a.excerpt && <p className="mt-2 line-clamp-3 text-slate-soft">{a.excerpt}</p>}{a.publishedAt && <p className="mt-3 text-xs text-slate-soft">{new Date(a.publishedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</p>}</Link></article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
