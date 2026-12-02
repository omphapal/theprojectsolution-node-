import Link from "next/link";
import { Breadcrumbs, Empty, PageHero, Unavailable } from "@/components/ui/Bits";
import ModelStage from "@/components/three/ModelStage";
import Photo from "@/components/ui/Photo";
import { listProjects } from "@/lib/api/services";
import { meta } from "@/lib/seo";

export const metadata = meta({ title: "Project Showcase", description: "Real project photographs, demonstrations and interactive 3D models from The Project Solution.", path: "/showcase" });

export default async function Showcase() {
  const r = await listProjects({ featured: true, pageSize: 24 });
  const items = r.ok ? r.data.items : [];
  const withModel = items.filter((p) => p.modelUrl);
  const withMedia = items.filter((p) => p.thumbnailUrl && !p.modelUrl);
  return (
    <>
      <Breadcrumbs items={[{ name: "Showcase", path: "/showcase" }]} />
      <PageHero eyebrow="Showcase" title="Real work, inspectable up close." lead="Only projects with published photographs, videos or 3D models appear here." />
      <div className="container-x space-y-16 pb-12">
        {!r.ok && <Unavailable what="The showcase" />}
        {r.ok && items.length === 0 && <Empty title="Showcase entries will appear once projects are marked as featured." />}
        {withModel.map((p) => (
          <section key={p.slug}><div className="mb-4 flex items-end justify-between gap-4"><h2 className="text-2xl">{p.title}</h2><Link href={`/projects/${p.slug}`} className="text-sm underline">Project details</Link></div><ModelStage url={p.modelUrl!} label={p.title} poster={p.thumbnailUrl} /></section>
        ))}
        {withMedia.length > 0 && (
          <section><h2 className="mb-6 text-2xl">Project photographs</h2><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{withMedia.map((p) => <Link key={p.slug} href={`/projects/${p.slug}`} className="group block"><Photo src={p.thumbnailUrl} alt={p.title} className="rounded-2xl" /><p className="mt-3 font-medium group-hover:underline">{p.title}</p></Link>)}</div></section>
        )}
      </div>
    </>
  );
}
