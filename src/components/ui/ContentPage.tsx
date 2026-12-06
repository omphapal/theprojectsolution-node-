import { Breadcrumbs, PageHero } from "./Bits";
import { getPage } from "@/lib/api/services";

/** Renders admin-managed page copy (plain paragraphs; never raw HTML). No invented legal text. */
export default async function ContentPage({ slug, title, path, eyebrow, lead, children }: { slug: string; title: string; path: string; eyebrow?: string; lead?: string; children?: React.ReactNode }) {
  const r = await getPage(slug);
  const body = r.ok ? r.data.body : "";
  return (
    <>
      <Breadcrumbs items={[{ name: title, path }]} />
      <PageHero eyebrow={eyebrow} title={r.ok && r.data.title ? r.data.title : title} lead={lead} />
      <div className="container-x pb-12">
        {body ? (
          <div className="max-w-3xl space-y-5 text-lg leading-relaxed">{body.split(/\n{2,}/).map((p, i) => (p.startsWith("# ") ? <h2 key={i} className="pt-4 text-2xl">{p.slice(2)}</h2> : <p key={i}>{p}</p>))}</div>
        ) : (
          <p className="max-w-xl rounded-2xl border border-dashed hairline p-8 text-slate-soft">This page&rsquo;s content has not been published yet. It is managed from the admin panel under Website Content.</p>
        )}
        {r.ok && r.data.updatedAt && <p className="mt-10 text-sm text-slate-soft">Last updated {new Date(r.data.updatedAt).toLocaleDateString("en-IN", { dateStyle: "long" })}</p>}
        {children}
      </div>
    </>
  );
}
