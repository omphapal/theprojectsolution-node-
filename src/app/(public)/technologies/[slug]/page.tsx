import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, MessageCircleQuestion, Wrench } from "lucide-react";
import GatedProjects from "@/components/access/GatedProjects";
import { Breadcrumbs, Empty } from "@/components/ui/Bits";
import { CountUp, Reveal } from "@/components/fx/Motion";
import { GROUP_COLOR, GROUP_ICON, groupId, techIcon } from "@/components/tech/identity";
import { getCatalogueShape } from "@/lib/projects-data";
import { countScope, previewsFor } from "@/lib/catalogue";
import { TECH, techBySlug } from "@/lib/tech";
import { GUIDES } from "@/lib/guides";
import { meta } from "@/lib/seo";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const t = techBySlug(slug);
  if (!t) notFound();
  return meta({ title: `${t.name} for Final-Year Projects`, description: `${t.summary} What to learn, what to install, viva questions and projects that use ${t.name}.`, path: `/technologies/${slug}` });
}

export default async function TechnologyPage({ params }: Params) {
  const { slug } = await params;
  const t = techBySlug(slug);
  if (!t) notFound();
  const { items } = await getCatalogueShape();
  const scope = { tech: t.slug };
  const projects = countScope(items, { ...scope, kind: "detailed" }).total;
  const ideas = countScope(items, { ...scope, kind: "topic" }).total;
  const total = projects + ideas;
  const siblings = TECH.filter((x) => x.group === t.group && x.slug !== t.slug);
  const guides = GUIDES.filter((g) => ["set-up-your-environment", "understand-source-code", "viva-preparation", ...(t.group === "Databases" ? ["design-a-database"] : [])].includes(g.slug));
  const index = TECH.findIndex((x) => x.slug === t.slug);
  const prev = TECH[(index - 1 + TECH.length) % TECH.length];
  const next = TECH[(index + 1) % TECH.length];
  const Icon = techIcon(t.slug, t.group);
  const GroupIcon = GROUP_ICON[t.group];
  const tc = { "--tc": GROUP_COLOR[t.group] } as CSSProperties;
  const install = [...t.setup, ...(t.kit ?? [])];

  return (
    <>
      <Breadcrumbs items={[{ name: "Technologies", path: "/technologies" }, { name: t.name, path: `/technologies/${t.slug}` }]} />

      <header className="container-x pt-5">
        <div className="stage grain on-dark relative isolate overflow-hidden rounded-[28px] px-5 py-10 sm:px-10 md:px-14 md:py-14" style={tc}>
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <span className="orb orb-a left-[-15%] top-[-40%] h-[26rem] w-[26rem] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--tc)_55%,transparent),transparent)]" />
            <span className="orb orb-b bottom-[-50%] right-[-10%] h-[28rem] w-[28rem] bg-[radial-gradient(closest-side,rgba(224,133,74,.22),transparent)]" />
            <div className="grid-floor absolute inset-0 opacity-60" />
          </div>
          <div className="grid items-center gap-10 lg:grid-cols-[1.4fr_1fr]">
            <div className="min-w-0">
              <Link href={`/technologies#${groupId(t.group)}`} className="enter tap inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-sm text-white/80 transition-colors hover:border-white/40 hover:text-white">
                <GroupIcon size={15} aria-hidden /> {t.group}
              </Link>
              <h1 className="t-h1 enter enter-1 mt-5 break-words">{t.name}</h1>
              <p className="t-lead enter enter-2 mt-5">{t.summary}</p>
              <nav aria-label="On this page" className="enter enter-3 mt-7">
                <ul className="flex flex-wrap gap-2">
                  {[["#learn-h", "What you'll learn"], ["#before-h", "Before you start"], ["#viva-h", "Viva questions"], ["#proj-h", "Projects"]].map(([h, l]) => (
                    <li key={h}><a href={h} className="chip tap">{l}</a></li>
                  ))}
                </ul>
              </nav>
            </div>
            <div className="enter enter-2 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-stretch lg:flex-col">
              <span aria-hidden className="tech-icon art-float hidden h-24 w-24 place-items-center self-start !rounded-[26px] sm:grid lg:h-28 lg:w-28 lg:self-end">
                <Icon size={44} strokeWidth={1.5} />
              </span>
              <dl className="grid flex-1 grid-cols-3 gap-px overflow-hidden rounded-2xl border border-white/12 bg-white/10">
                <Stat label="Catalogue projects" value={projects} />
                <Stat label="Project ideas" value={ideas} />
                <Stat label="Viva questions" value={t.viva.length} />
              </dl>
            </div>
          </div>
        </div>
      </header>

      <div className="container-x grid gap-6 pb-16 pt-12 md:grid-cols-2 md:pt-16">
        <Reveal as="section" className="sheet min-w-0 p-6 sm:p-7" aria-labelledby="learn-h">
          <SectionTitle id="learn-h" icon={<BookOpen size={20} />} style={tc}>What you&rsquo;ll learn</SectionTitle>
          <ul className="mt-5 space-y-2.5">{t.learn.map((x) => <li key={x} className="flex gap-3"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-plum" aria-hidden /><span className="min-w-0">{x}</span></li>)}</ul>
        </Reveal>
        <Reveal as="section" delay={0.08} className="sheet min-w-0 p-6 sm:p-7" aria-labelledby="before-h">
          <SectionTitle id="before-h" icon={<Wrench size={20} />} style={tc}>Before you start</SectionTitle>
          <ul className="mt-5 flex flex-wrap gap-2">{t.before.map((x) => <li key={x} className="rounded-lg bg-saffron-soft px-3 py-1.5">{x}</li>)}</ul>
          <h3 className="t-meta mt-6 text-muted">What to install</h3>
          <ul className="mt-2 space-y-1.5">{install.map((x) => <li key={x} className="flex gap-2.5"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-emerald" /><span className="min-w-0">{x}</span></li>)}</ul>
          <a href={t.docs.url} target="_blank" rel="noopener noreferrer" className="link mt-5 inline-flex items-center gap-1">{t.docs.label} <ArrowUpRight size={15} aria-hidden /><span className="sr-only">(opens in a new tab)</span></a>
        </Reveal>
        <Reveal as="section" className="night on-dark min-w-0 rounded-[20px] p-6 sm:p-8 md:col-span-2" aria-labelledby="viva-h">
          <SectionTitle id="viva-h" icon={<MessageCircleQuestion size={20} />} style={tc}>Viva questions about {t.name}</SectionTitle>
          <ol className="mt-6 grid gap-3 md:grid-cols-2">
            {t.viva.map((q, i) => (
              <li key={q} className="flex min-w-0 gap-3 rounded-xl border border-white/12 bg-white/[0.04] p-4 transition-colors hover:border-white/25 hover:bg-white/[0.07]">
                <span className="font-mono text-saffron">{String(i + 1).padStart(2, "0")}</span><span className="min-w-0">{q}</span>
              </li>
            ))}
          </ol>
          <Link href="/learn/viva-preparation" className="link mt-6 inline-block">How to prepare for the viva</Link>
        </Reveal>
      </div>

      <section className="container-x pb-16" aria-labelledby="proj-h">
        <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 id="proj-h" className="t-h2 min-w-0">Projects using {t.name}</h2>
          {total > 0 && <Link href={`/projects?tech=${t.slug}`} className="btn btn-ghost btn-sm tap">All {total} in the explorer</Link>}
        </Reveal>
        {total ? (
          <GatedProjects count={total} label={`${t.name} projects and ideas`} previews={previewsFor(items, scope, 6)} scope={scope} limit={9} />
        ) : (
          <Empty title={`No catalogue project lists ${t.name} yet.`}>
            <Link href="/custom-project" className="link">Request a {t.name} project</Link>
          </Empty>
        )}
      </section>

      <section className="container-x grid gap-8 pb-12 md:grid-cols-2" aria-label="Keep learning">
        <Reveal className="min-w-0">
          <h2 className="t-meta mb-3 text-muted">Related guides</h2>
          <ul className="space-y-1">{guides.map((g) => <li key={g.slug}><Link href={`/learn/${g.slug}`} className="link inline-flex min-h-9 items-center">{g.title}</Link></li>)}</ul>
        </Reveal>
        {siblings.length > 0 && (
          <Reveal delay={0.08} className="min-w-0">
            <h2 className="t-meta mb-3 text-muted">More in {t.group}</h2>
            <ul className="flex flex-wrap gap-2">
              {siblings.map((s) => {
                const SIcon = techIcon(s.slug, s.group);
                return <li key={s.slug}><Link href={`/technologies/${s.slug}`} className="chip tap"><SIcon size={15} aria-hidden className="text-muted" />{s.name}</Link></li>;
              })}
            </ul>
          </Reveal>
        )}
      </section>

      <nav aria-label="Other technologies" className="container-x grid gap-3 pb-6 sm:grid-cols-2">
        <Link href={`/technologies/${prev.slug}`} className="sheet lift tap group flex min-w-0 items-center gap-4 p-5">
          <ArrowLeft size={18} aria-hidden className="shrink-0 text-muted transition-transform duration-300 group-hover:-translate-x-1" />
          <span className="min-w-0"><span className="t-meta block text-muted">Previous</span><span className="block truncate font-semibold">{prev.name}</span></span>
        </Link>
        <Link href={`/technologies/${next.slug}`} className="sheet lift tap group flex min-w-0 items-center justify-end gap-4 p-5 text-right">
          <span className="min-w-0"><span className="t-meta block text-muted">Next</span><span className="block truncate font-semibold">{next.name}</span></span>
          <ArrowRight size={18} aria-hidden className="shrink-0 text-muted transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
      </nav>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 bg-night/60 p-3 sm:p-4">
      <dt className="text-[0.7rem] leading-tight text-white/60 sm:text-xs">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl"><CountUp value={value} className="!text-left" /></dd>
    </div>
  );
}

function SectionTitle({ id, icon, style, children }: { id: string; icon: React.ReactNode; style: CSSProperties; children: React.ReactNode }) {
  return (
    <h2 id={id} className="t-h3 flex items-center gap-3">
      <span aria-hidden className="tech-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={style}>{icon}</span>
      <span className="min-w-0">{children}</span>
    </h2>
  );
}
