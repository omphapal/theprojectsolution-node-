import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Lightbulb } from "lucide-react";
import { Breadcrumbs, JsonLd } from "@/components/ui/Bits";
import GatedProjects from "@/components/access/GatedProjects";
import ProjectActions from "@/components/projects/ProjectActions";
import ProjectGate from "@/components/projects/ProjectGate";
import ProjectVisual from "@/components/projects/ProjectVisual";
import CompareTray from "@/components/projects/CompareTray";
import { RecentlyExplored, TrackView } from "@/components/projects/RecentTracker";
import { getCatalogueProject, getCatalogueShape, getProjectIndex } from "@/lib/projects-data";
import { countScope, domainLabel, previewsFor, profileOf, themeName, trackOf, type CatalogueProject } from "@/lib/catalogue";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { meta } from "@/lib/seo";
import { abs } from "@/lib/site";

type P = { params: Promise<{ slug: string }> };
export const revalidate = 300;

/** Detailed projects are pre-rendered; the 668 topic pages render on first request and are then cached. */
export async function generateStaticParams() {
  const index = await getProjectIndex();
  return index.filter((p) => p.kind === "detailed").map((p) => ({ slug: p.slug }));
}

/** The public teaser: the project's title and its one-line summary (the API never sends more without a session). */
const describe = (p: CatalogueProject) => p.abstract
  ? `${p.abstract}${p.technologies.length ? ` Technologies: ${p.technologies.join(", ")}.` : ""}`
  : `${p.title} — a final-year project idea in ${trackOf(p.domain).label}. Full scope, technology stack and deliverables are shared on enquiry.`;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const { project: p } = await getCatalogueProject(slug);
  if (!p) notFound();
  const m = meta({ title: `${p.title} — ${p.kind === "topic" ? "Project Idea" : "Final Year Project"}`, description: describe(p), path: `/projects/${p.slug}` });
  // Title-only ideas stay out of the index until an admin enriches them (thin content); links are still followed.
  return p.kind === "topic" ? { ...m, robots: { index: false, follow: true } } : m;
}

export default async function ProjectDetail({ params }: P) {
  const { slug } = await params;
  const [{ project: p }, shape] = await Promise.all([getCatalogueProject(slug), getCatalogueShape()]);
  if (!p) notFound();
  const t = trackOf(p.domain);
  const prof = profileOf(p);
  const heroPhoto = p.hero?.kind === "PHOTO" ? p.hero : undefined;
  const uploaded = p.hero?.kind === "UPLOAD" ? p.hero : undefined;
  // Related projects are named only once the catalogue is unlocked; until then the same domain's count and art.
  const relatedScope = { track: [t.key] };
  const relatedCount = Math.max(0, countScope(shape.items, relatedScope).total - 1);

  return (
    <>
      <TrackView slug={p.slug} />
      <section className="stage grain on-dark relative -mt-[var(--header-h)] overflow-hidden pt-[var(--header-h)]" aria-labelledby="project-title">
        <Breadcrumbs dark items={[{ name: "Explore projects", path: "/projects" }, { name: t.label, path: `/projects?track=${t.key}` }, { name: p.title, path: `/projects/${p.slug}` }]} />
        <div className="container-x relative z-10 grid gap-8 pb-12 pt-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:pb-16 lg:pt-14">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="glass t-meta inline-flex items-center gap-2 !rounded-full px-3 py-1.5 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{domainLabel(p)}</span>
              {p.kind === "topic" && <span className="glass t-meta inline-flex items-center gap-1.5 !rounded-full px-3 py-1.5"><Lightbulb size={13} aria-hidden />Project idea</span>}
              {p.branch && <span className="glass t-meta !rounded-full px-3 py-1.5">{p.branch}</span>}
              <span className="glass t-meta !rounded-full px-3 py-1.5">{prof.build}</span>
            </p>
            <h1 id="project-title" className="t-h1 mt-6 max-w-3xl [overflow-wrap:anywhere]">{p.title}</h1>
            <p className="t-lead mt-5 max-w-2xl">{p.abstract ?? "A project idea from our topic list. We shape the scope, stack and deliverables with you to match your college’s requirements."}</p>
            {(p.technologies.length > 0 || p.themes.length > 0) && (
              <ul className="mt-6 flex flex-wrap gap-1.5" aria-label="Technologies and themes">
                {p.technologies.map((x) => <li key={x} className="tag tag-glass !min-h-8 !text-[0.8rem]">{x}</li>)}
                {p.themes.map((x) => <li key={x} className="tag tag-glass !min-h-8 !text-[0.8rem] opacity-80">{themeName(x)}</li>)}
              </ul>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#details" className="btn btn-primary btn-lg">View full details</a>
              <WhatsAppCTA ctx={{ kind: "project", title: p.title }} label="Ask on WhatsApp" variant="glass" size="lg" />
              <ProjectActions slug={p.slug} title={p.title} tone="glass" />
            </div>
          </div>
          <figure className="relative min-w-0">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[22px] ring-1 ring-white/15">
              {uploaded
                // eslint-disable-next-line @next/next/no-img-element -- image chosen in the admin's media library, served by the API
                ? <img src={uploaded.path} alt={uploaded.alt} className="absolute inset-0 h-full w-full object-cover" />
                : heroPhoto
                ? <Image src={heroPhoto.path} alt={heroPhoto.alt} fill priority sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" />
                : <ProjectVisual slug={p.slug} domain={p.domain} visual={p.visual} title={p.title} tone="dark" />}
            </div>
            <figcaption className="t-meta mt-3 text-white/55">
              {uploaded ? "Project image." : heroPhoto ? <>Representative photo of the hardware named in this project — not the delivered build. <Link href="/credits" className="underline">Credits</Link></> : "Illustration — not a screenshot of the delivered project."}
            </figcaption>
          </figure>
        </div>
      </section>

      <div className="container-x grid gap-12 pb-20 pt-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0" id="details">
          <ProjectGate slug={p.slug} title={p.title} domain={p.domain} visual={p.visual} />
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-5">
            <div className="stage on-dark overflow-hidden rounded-2xl p-5 text-white">
              <p className="text-lg font-semibold leading-tight">Want this project, or a version of it?</p>
              <p className="mt-2 text-sm text-white/75">Tell us your college&rsquo;s requirements and we&rsquo;ll shape it with you.</p>
              <Link href={`/custom-project?base=${encodeURIComponent(p.slug)}`} className="btn btn-primary btn-sm mt-4 w-full">Customize My Project</Link>
              <WhatsAppCTA ctx={{ kind: "customise", title: p.title }} label="Customise on WhatsApp" size="sm" variant="glass" className="mt-2 w-full" />
            </div>
          </div>
        </aside>
      </div>

      {relatedCount > 0 && (
        <section className="container-x pb-16" aria-labelledby="related-h">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 id="related-h" className="t-h2">Related projects</h2>
            <Link href={`/projects?track=${t.key}`} className="btn btn-ghost btn-sm">All {t.label} projects</Link>
          </div>
          <GatedProjects count={relatedCount} label={`${t.label} projects`} domain={t.key} previews={previewsFor(shape.items, relatedScope, 3)} limit={3}
            related={{ slug: p.slug, domain: p.domain, themes: p.themes, technologies: p.technologies }} />
        </section>
      )}
      <RecentlyExplored exclude={p.slug} />
      <CompareTray />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "CreativeWork", name: p.title, description: describe(p), url: abs(`/projects/${p.slug}`),
        keywords: [...p.technologies, t.label].join(", "), educationalLevel: "Undergraduate", learningResourceType: p.kind === "topic" ? "Project idea" : "Project",
        isAccessibleForFree: false, hasPart: { "@type": "WebPageElement", isAccessibleForFree: false, cssSelector: "#details" },
      }} />
    </>
  );
}
