import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BookOpen, Check, Cpu, GraduationCap, Hammer, MessageCircleQuestion, Package, Wrench } from "lucide-react";
import FaqList from "@/components/ui/Faq";
import { Breadcrumbs, JsonLd } from "@/components/ui/Bits";
import ProjectCard from "@/components/projects/ProjectCard";
import ProjectActions from "@/components/projects/ProjectActions";
import CompareTray from "@/components/projects/CompareTray";
import { RecentlyExplored, TrackView } from "@/components/projects/RecentTracker";
import ModelStage from "@/components/three/ModelStage";
import { getCatalogue, getCatalogueProject } from "@/lib/projects-data";
import { profileOf, projectPhoto, trackOf } from "@/lib/catalogue";
import ParallaxPhoto from "@/components/fx/ParallaxPhoto";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { faqJsonLd, meta } from "@/lib/seo";
import { abs } from "@/lib/site";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const { project: p } = await getCatalogueProject(slug);
  // Resolve 404 here (before streaming starts) so the status is a real 404. If the API is down, captured
  // live-site projects still render; an unknown slug is a 404 rather than a soft-200 "unavailable" page.
  if (!p) notFound();
  const description = p.metaDescription ?? `${p.abstract ?? ""} Technologies: ${(p.technologies ?? []).join(", ")}.`.trim();
  return {
    ...meta({ title: p.seoTitle ?? `${p.title} — Final Year Project`, description, path: `/projects/${p.slug}`, image: p.thumbnailUrl }),
    ...(p.canonicalUrl ? { alternates: { canonical: p.canonicalUrl } } : {}),
  };
}

function Block({ id, icon, title, note, children }: { id: string; icon: React.ReactNode; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 border-t border-line pt-10">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-soft text-plum" aria-hidden>{icon}</span>
        <h2 id={`${id}-h`} className="t-h3 !text-[1.6rem]">{title}</h2>
      </div>
      {note && <p className="t-meta mt-3 text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

const Ticks = ({ items }: { items: string[] }) => (
  <ul className="grid gap-2.5 sm:grid-cols-2">
    {items.map((i) => <li key={i} className="flex gap-3 rounded-xl border border-line bg-card px-4 py-3"><Check size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden />{i}</li>)}
  </ul>
);

export default async function ProjectDetail({ params }: P) {
  const { slug } = await params;
  const [{ project: p }, catalogue] = await Promise.all([getCatalogueProject(slug), getCatalogue()]);
  if (!p) {
    notFound();
  }
  const t = trackOf(p.category);
  const photo = projectPhoto(p.slug, p.category);
  const prof = profileOf(p);
  const learn = [...new Set(prof.techs.flatMap((x) => x.learn))].slice(0, 10);
  const before = [...new Set(prof.techs.flatMap((x) => x.before))];
  const setup = [...new Set(prof.techs.flatMap((x) => x.setup))];
  const kit = [...new Set(prof.techs.flatMap((x) => x.kit ?? []))];
  const hardwareItems = p.hardware?.length ? p.hardware : (p.technologies ?? []).filter((x) => prof.techs.some((tt) => tt.hardware && tt.match.test(x)));
  const viva = [...new Set([
    `Explain ${p.title} in two minutes: the problem, your solution and who benefits.`,
    ...(p.features ?? []).slice(0, 3).map((f) => `How does “${f.replace(/\.$/, "")}” work, from input to output?`),
    ...prof.techs.slice(0, 4).map((x) => x.viva[0]),
  ])];
  const related = catalogue.items
    .filter((x) => x.slug !== p.slug)
    .map((x) => ({ x, score: (trackOf(x.category).key === t.key ? 2 : 0) + profileOf(x).techs.filter((a) => prof.techs.some((b) => b.slug === a.slug)).length }))
    .filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((r) => r.x);
  const toc = [
    ["build", "What you'll build"], ["get", "What you get"], ["stack", "Technology stack"], ["learn", "What you'll learn"],
    ["need", "What you need"], ["before", "Before you start"], ["viva", "Viva preparation"],
  ].filter(([id]) => id !== "get" || p.deliverables?.length);

  return (
    <>
      <TrackView slug={p.slug} />
      <section className="stage grain on-dark relative -mt-[var(--header-h)] overflow-hidden pt-[var(--header-h)]" aria-labelledby="project-title">
        <ParallaxPhoto src={p.thumbnailUrl ?? photo.src} alt="" priority className="opacity-55" />
        <div aria-hidden className="absolute inset-0 opacity-70 mix-blend-multiply" style={{ background: t.grad }} />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,8,32,.35),rgba(11,8,32,.55)_50%,rgba(11,8,32,.95))]" />
        <Breadcrumbs dark items={[{ name: "Explore projects", path: "/projects" }, ...(p.category ? [{ name: p.category, path: `/projects?track=${t.key}` }] : []), { name: p.title, path: `/projects/${p.slug}` }]} />
        <div className="container-x relative z-10 grid gap-8 pb-14 pt-10 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:pb-20 lg:pt-20">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="glass t-meta inline-flex items-center gap-2 !rounded-full px-3 py-1.5 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{p.category ?? t.label}</span>
              {p.branch && <span className="glass t-meta !rounded-full px-3 py-1.5">{p.branch}</span>}
              <span className="glass t-meta !rounded-full px-3 py-1.5">{prof.build}</span>
            </p>
            <h1 id="project-title" className="t-h1 mt-6 max-w-3xl">{p.title}</h1>
            {p.abstract && <p className="t-lead mt-5 !text-white/85">{p.abstract}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <WhatsAppCTA ctx={{ kind: "project", title: p.title }} label="Ask about this project" size="lg" />
              <Link href={`/contact?project=${encodeURIComponent(p.slug)}`} className="btn btn-glass btn-lg">Send an enquiry</Link>
              <ProjectActions slug={p.slug} title={p.title} tone="glass" />
            </div>
          </div>
          <div className="glass p-5 sm:p-6" data-spotlight>
            <p className="t-kicker relative z-10 text-cyan">Technology stack</p>
            <ul className="relative z-10 mt-3 flex flex-wrap gap-1.5" aria-label="Technologies">{(p.technologies ?? []).map((x) => <li key={x} className="tag tag-glass !min-h-8 !text-[0.8rem]">{x}</li>)}</ul>
            {!!p.features?.length && (
              <>
                <p className="t-kicker relative z-10 mt-5 text-cyan">Key features</p>
                <ul className="relative z-10 mt-2 space-y-1.5 text-white/90">{p.features.slice(0, 4).map((x) => <li key={x} className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-[#4ade80]" aria-hidden />{x}</li>)}</ul>
              </>
            )}
            <div className="relative z-10 mt-5 border-t border-white/15 pt-4"><WhatsAppCTA ctx={{ kind: "customise", title: p.title }} label="Customise it for my college" variant="link" className="!text-[#6ee7a0]" /></div>
          </div>
        </div>
        {!p.thumbnailUrl && <p className="container-x t-meta relative z-10 pb-4 text-white/60">Representative photo — not a picture of the delivered project. <Link href="/credits" className="underline">Image credits</Link></p>}
      </section>

      <div className="container-x grid gap-12 pb-20 lg:grid-cols-[1fr_17rem]">
        <div className="min-w-0 space-y-12">
          <Block id="build" icon={<Hammer size={19} />} title="What you'll build">
            {p.description ? <div className="max-w-3xl space-y-4 leading-relaxed text-ink-2">{p.description.split(/\n{2,}/).map((x, i) => <p key={i}>{x}</p>)}</div> : null}
            {p.problemStatement && <><h3 className="mt-6 font-display text-lg font-semibold">Problem statement</h3><p className="mt-2 text-ink-2">{p.problemStatement}</p></>}
            {p.proposedSolution && <><h3 className="mt-6 font-display text-lg font-semibold">Proposed solution</h3><p className="mt-2 text-ink-2">{p.proposedSolution}</p></>}
            {!!p.features?.length && <><h3 className="mb-3 mt-6 font-display text-lg font-semibold">Key features</h3><Ticks items={p.features} /></>}
            {!!p.objectives?.length && <><h3 className="mb-3 mt-6 font-display text-lg font-semibold">Objectives</h3><Ticks items={p.objectives} /></>}
            {!!p.modules?.length && <><h3 className="mb-3 mt-6 font-display text-lg font-semibold">Modules</h3><Ticks items={p.modules} /></>}
            {p.systemArchitecture && <><h3 className="mt-6 font-display text-lg font-semibold">System architecture</h3><p className="mt-2 whitespace-pre-line text-ink-2">{p.systemArchitecture}</p></>}
          </Block>

          {!!p.deliverables?.length && (
            <Block id="get" icon={<Package size={19} />} title="What you get" note="As listed for this project. Confirm the exact package when you enquire.">
              <Ticks items={p.deliverables} />
            </Block>
          )}

          <Block id="stack" icon={<Cpu size={19} />} title="Technology stack">
            <ul className="grid gap-3 sm:grid-cols-2">
              {(p.technologies ?? []).map((raw) => {
                const k = prof.techs.find((x) => x.match.test(raw) && x.slug !== "python" && x.slug !== "javascript") ?? prof.techs.find((x) => x.match.test(raw));
                return (
                  <li key={raw} className="rounded-xl border border-line bg-card p-4">
                    <p className="font-semibold">{raw}</p>
                    {k ? <p className="mt-1 text-sm text-ink-2">{k.summary} <Link href={`/technologies/${k.slug}`} className="link text-sm">Learn {k.name}</Link></p> : <p className="mt-1 text-sm text-muted">Listed in this project&rsquo;s stack.</p>}
                  </li>
                );
              })}
            </ul>
          </Block>

          {learn.length > 0 && (
            <Block id="learn" icon={<GraduationCap size={19} />} title="What you'll learn" note="General guidance based on the technologies this project lists.">
              <ul className="grid gap-2 sm:grid-cols-2">{learn.map((x) => <li key={x} className="flex gap-2.5"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-plum" aria-hidden />{x}</li>)}</ul>
            </Block>
          )}

          <Block id="need" icon={<Wrench size={19} />} title="What you need" note={p.software?.length || p.hardware?.length ? undefined : "Typical setup for this stack. Exact versions are confirmed with the project."}>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-line bg-card p-5">
                <p className="t-meta text-muted">Software</p>
                <ul className="mt-3 space-y-2">{(p.software?.length ? p.software : setup).map((x) => <li key={x} className="flex gap-2.5"><Check size={16} className="mt-1 shrink-0 text-emerald" aria-hidden />{x}</li>)}</ul>
              </div>
              <div className="rounded-2xl border border-line bg-card p-5">
                <p className="t-meta text-muted">Hardware</p>
                {prof.hardware || p.hardware?.length ? (
                  <>
                    {hardwareItems.length > 0 && <p className="mt-3 text-sm text-ink-2">Listed in this project: <strong className="text-ink">{hardwareItems.join(", ")}</strong></p>}
                    <ul className="mt-3 space-y-2">{kit.map((x) => <li key={x} className="flex gap-2.5"><Check size={16} className="mt-1 shrink-0 text-emerald" aria-hidden />{x}</li>)}</ul>
                  </>
                ) : (
                  <p className="mt-3 text-ink-2">No special hardware — a laptop or desktop is enough.{kit.length > 0 && <> Also useful: {kit.join("; ").toLowerCase()}.</>}</p>
                )}
              </div>
            </div>
          </Block>

          {before.length > 0 && (
            <Block id="before" icon={<BookOpen size={19} />} title="Before you start" note="Prerequisites and official documentation for this stack.">
              <ul className="flex flex-wrap gap-2">{before.map((x) => <li key={x} className="rounded-lg bg-saffron-soft px-3 py-1.5 text-[0.92rem]">{x}</li>)}</ul>
              <ul className="mt-5 space-y-1.5">{prof.techs.map((x) => <li key={x.slug}><a href={x.docs.url} target="_blank" rel="noopener noreferrer" className="link">{x.docs.label} ↗</a></li>)}</ul>
            </Block>
          )}

          <Block id="viva" icon={<MessageCircleQuestion size={19} />} title="Prepare for your viva" note="Questions examiners commonly ask about projects like this.">
            <ol className="space-y-2.5">{viva.map((q, i) => <li key={q} className="flex gap-3 rounded-xl border border-line bg-card px-4 py-3"><span className="font-mono text-sm text-plum">{String(i + 1).padStart(2, "0")}</span>{q}</li>)}</ol>
            <Link href="/learn/viva-preparation" className="link mt-5 inline-block">Read the full viva preparation guide →</Link>
          </Block>

          {!!p.documentation?.length && (
            <section className="border-t border-line pt-10"><h2 className="t-h3">Documentation</h2>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">{p.documentation.map((d, i) => <li key={`${d.url}-${i}`} className="rounded-xl border border-line bg-card p-4"><a className="link" href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a>{d.kind && <p className="mt-1 text-sm text-muted">{d.kind}</p>}</li>)}</ul>
            </section>
          )}
          {!!p.gallery?.length && (
            <section className="border-t border-line pt-10"><h2 className="t-h3">Screenshots</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">{p.gallery.map((g, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <figure key={i}><img src={g.url} alt={g.alt ?? `${p.title} screenshot ${i + 1}`} loading="lazy" className="rounded-xl border border-line" />{g.caption && <figcaption className="mt-2 text-sm text-muted">{g.caption}</figcaption>}</figure>
              ))}</div>
            </section>
          )}
          {p.videoUrl && <section className="border-t border-line pt-10"><h2 className="t-h3">Demonstration video</h2><video controls preload="none" className="mt-5 w-full rounded-2xl" src={p.videoUrl} /></section>}
          {p.modelUrl && <section className="border-t border-line pt-10"><h2 className="t-h3">Interactive 3D model</h2><div className="mt-5"><ModelStage url={p.modelUrl} label={p.title} poster={p.thumbnailUrl} /></div></section>}
          {!!p.faqs?.length && <section className="border-t border-line pt-10"><h2 className="t-h3">Project FAQ</h2><div className="mt-5"><FaqList faqs={p.faqs} /></div><JsonLd data={faqJsonLd(p.faqs)} /></section>}

          {p.origin === "live-site" && p.sourceUrl && (
            <p className="border-t border-line pt-6 text-sm text-muted">Project details as published on the <a href={p.sourceUrl} className="underline" rel="noopener">original project page</a>.</p>
          )}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-5">
            <nav aria-label="On this page" className="rounded-2xl border border-line bg-card p-4">
              <p className="t-meta mb-2 text-muted">On this page</p>
              <ul>{toc.map(([id, l]) => <li key={id}><a href={`#${id}`} className="flex min-h-9 items-center text-[0.95rem] hover:text-plum">{l}</a></li>)}</ul>
            </nav>
            <div className="stage on-dark overflow-hidden rounded-2xl p-5 text-white">
              <p className="font-display text-lg font-semibold leading-tight">Want this project, or a version of it?</p>
              <p className="mt-2 text-sm text-white/75">Ask about customisation, setup and documentation.</p>
              <WhatsAppCTA ctx={{ kind: "customise", title: p.title }} label="Customise on WhatsApp" size="sm" className="mt-4 w-full" />
              <Link href={`/custom-project?base=${encodeURIComponent(p.slug)}`} className="btn btn-glass btn-sm mt-2 w-full">Send a custom brief</Link>
            </div>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="container-x pb-16" aria-labelledby="related-h">
          <h2 id="related-h" className="t-h2 mb-8">Related projects</h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((x) => <li key={x.slug}><ProjectCard p={x} /></li>)}</ul>
        </section>
      )}
      <RecentlyExplored items={catalogue.items} exclude={p.slug} />
      <CompareTray items={catalogue.items} />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "CreativeWork", name: p.title, description: p.abstract, url: abs(`/projects/${p.slug}`),
        keywords: p.technologies?.join(", "), educationalLevel: "Undergraduate", learningResourceType: "Project",
        ...(p.updatedAt ? { dateModified: p.updatedAt } : {}),
      }} />
    </>
  );
}
