import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import Photo from "@/components/ui/Photo";
import Reveal from "@/components/ui/Reveal";
import Marquee from "@/components/ui/Marquee";
import FaqList from "@/components/ui/Faq";
import { ArrowLink, JsonLd, SectionHead } from "@/components/ui/Bits";
import ProjectCard from "@/components/projects/ProjectCard";
import FeaturedProjectShowcase from "@/components/home/FeaturedProjectShowcase";
import HeroStage from "@/components/three/HeroStage";
import EngineeringHeroVisual from "@/components/home/EngineeringHeroVisual";
import DomainTabs from "@/components/home/DomainTabs";
import ProcessTimeline from "@/components/home/ProcessTimeline";
import EnquiryForm from "@/components/forms/EnquiryForm";
import { CHALLENGES, DEFAULT_DOMAINS, DEFAULT_TECHNOLOGIES, DELIVERABLES, PROCESS, SERVICES } from "@/lib/site";
import { getSiteSettings, listArticles, listBranches, listDomains, listFaqs, listProjects, listTechnologies, listTestimonials } from "@/lib/api/services";
import { faqJsonLd, meta } from "@/lib/seo";
import type { Taxonomy } from "@/lib/api/types";

export const dynamic = "force-dynamic";
export const metadata = meta({
  title: "Engineering Projects & Technical Guidance",
  description: "Explore engineering and final-year projects in AI/ML, Python, Java, Android, IoT and robotics, and get guidance to turn your idea into a working project.",
  path: "/",
});

export default async function Home() {
  const [featured, latest, domainsR, branchesR, techR, faqR, testiR, articlesR, settingsR] = await Promise.all([
    listProjects({ featured: true, pageSize: 6 }),
    listProjects({ sort: "newest", pageSize: 6 }),
    listDomains(), listBranches(), listTechnologies(), listFaqs(), listTestimonials(), listArticles(1), getSiteSettings(),
  ]);

  const techs = techR.ok && techR.data.length ? techR.data.map((t) => t.name) : DEFAULT_TECHNOLOGIES;
  const domains: (Taxonomy & { placeholder?: boolean })[] = domainsR.ok && domainsR.data.length ? domainsR.data : DEFAULT_DOMAINS.map((name, i) => ({ id: i, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, placeholder: true }));
  const faqs = faqR.ok ? faqR.data : [];
  const testimonials = testiR.ok ? testiR.data : [];
  const articles = articlesR.ok ? articlesR.data.items.slice(0, 3) : [];
  const stats = settingsR.ok ? (settingsR.data.stats ?? []).filter((s) => s.label && s.value) : [];
  const featuredItems = featured.ok ? featured.data.items : [];
  const latestItems = latest.ok ? latest.data.items : [];
  const branches = branchesR.ok ? branchesR.data : [];

  return (
    <>
      {/* 01 HERO */}
      <section className="hero-shell on-dark relative isolate overflow-hidden bg-navy text-white">
        <div className="container-x grid min-h-[min(48rem,calc(100dvh-var(--header-h)))] items-center gap-10 py-14 lg:grid-cols-[0.92fr_1.08fr] lg:py-10">
          <div className="max-w-2xl">
            <p className="eyebrow flex items-center gap-2 !text-brand-lilac"><span className="inline-block h-2 w-2 rounded-full bg-brand-lilac shadow-[0_0_18px_rgba(228,211,234,.65)]" /> Engineering projects · Technical guidance</p>
            <h1 className="display hero-title mt-6 text-[clamp(2.75rem,6vw,5.4rem)]">Build the project you&rsquo;ll be <span className="bg-gradient-to-r from-brand-lilac via-white to-brand-purple-light bg-clip-text text-transparent">proud to explain.</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-white/70">
              Find a direction across software, AI, connected hardware and robotics—with technical guidance to shape the details.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/projects" className="btn btn-primary">Explore Projects <ArrowRight size={18} aria-hidden /></Link>
              <Link href="/custom-project" className="btn btn-ghost">Share Your Idea</Link>
            </div>
            <form action="/projects" role="search" className="mt-9 flex max-w-xl gap-2 rounded-2xl border border-white/15 bg-white/[0.06] p-2 backdrop-blur-sm">
              <input name="q" type="search" aria-label="Search projects" placeholder="Search project titles, technology, branch…" className="field min-w-0 flex-1 !border-transparent !bg-transparent !text-white placeholder:text-white/45 focus:!border-white/20 focus:!bg-white/5" />
              <button className="btn shrink-0 bg-white text-ink hover:bg-brand-lilac">Search</button>
            </form>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-white/45">
              {["Software", "AI & Data", "IoT & Embedded", "Robotics"].map((item) => <span key={item}>{item}</span>)}
            </div>
          </div>
          <EngineeringHeroVisual />
        </div>
      </section>

      {/* 02 MARQUEE */}
      <Marquee items={techs} />

      {/* 03 CAPABILITIES (+ verified stats if backend provides them) */}
      <section className="container-x py-16">
        <ul className="grid gap-px overflow-hidden rounded-2xl border hairline bg-ink/10 sm:grid-cols-2 lg:grid-cols-4">
          {["Project-focused technical guidance", "Software and hardware domains", "Structured project documentation", "Custom academic requirements"].map((t, i) => (
            <li key={t} className="bg-ivory p-6"><span className="font-mono text-xs text-signal">0{i + 1}</span><p className="mt-3 text-lg font-medium leading-snug">{t}</p></li>
          ))}
        </ul>
        {stats.length > 0 && (
          <dl className="mt-10 grid grid-cols-2 gap-6 md:grid-cols-4">
            {stats.map((s) => (<div key={s.label}><dd className="text-4xl font-semibold tracking-tight">{s.value}</dd><dt className="mt-1 text-sm text-slate-soft">{s.label}</dt></div>))}
          </dl>
        )}
      </section>

      {/* 04 WHAT WE DO */}
      <section className="container-x pb-24">
        <SectionHead eyebrow="What we do" title="Everything you need to move your project forward." lead="Explore our engineering, software and technical project capabilities." />
        <div className="mt-14 grid items-start gap-5 md:grid-cols-6">
          {SERVICES.map((s, i) => {
            const span = [4, 2, 3, 3, 2, 4, 3, 3][i];
            const colClass = span === 4 ? "md:col-span-4" : span === 2 ? "md:col-span-2" : "md:col-span-3";
            return (
              <Reveal key={s.slug} delay={(i % 3) * 60} className={colClass}>
                <Link href={`/services/${s.slug}`} className={`group flex flex-col overflow-hidden rounded-3xl border hairline bg-ivory transition-shadow hover:shadow-[0_20px_50px_-24px_rgba(11,27,58,0.4)] ${i % 5 === 0 ? "md:flex-row" : ""}`}>
                  <div className={`${i % 5 === 0 ? "md:w-1/2" : ""} overflow-hidden`}>
                    <div className="transition-transform duration-700 group-hover:scale-105"><Photo slot={`services/${s.slug}`} alt={s.photo} subject={s.photo} sizes={span === 4 ? "(min-width:1024px) 50vw, (min-width:768px) 66vw, 100vw" : "(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw"} ratio={span === 2 ? "aspect-[16/10]" : "aspect-[16/9]"} /></div>
                  </div>
                  <div className="flex flex-1 flex-col p-6 md:p-7">
                    <span className="font-mono text-xs text-signal">{s.n}</span>
                    <h3 className="mt-2 text-2xl leading-tight">{s.title}</h3>
                    <p className="mt-3 text-slate-soft">{s.summary}</p>
                    <ul className="mt-4 flex flex-wrap gap-1.5">{s.tech.slice(0, 4).map((t) => <li key={t} className="rounded-full border hairline px-2.5 py-0.5 text-xs">{t}</li>)}</ul>
                    <span className="mt-auto pt-5 text-sm font-medium text-cobalt">Explore service →</span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 05 SPECIALIST EXPERIENCE */}
      <section className="on-dark bg-ink py-24 text-white">
        <div className="container-x grid gap-14 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionHead dark eyebrow="Specialist areas" title="Engineering meets practical implementation." lead="From neural networks to motor controllers, we help you connect theory to something that actually runs." />
            <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-3 text-white/85">
              {["AI and machine learning", "Computer vision", "NLP", "Robotics", "Embedded systems", "Industrial automation", "Electronics", "Hardware integration"].map((t) => (
                <li key={t} className="flex items-center gap-2.5"><Check size={16} className="text-signal" aria-hidden />{t}</li>
              ))}
            </ul>
          </div>
          <Photo slot="home/engineering-lab" alt="Illustrative Arduino Uno board and breadboard on a dark work surface" subject="Illustrative engineering hardware" sizes="(min-width:1024px) 50vw, 100vw" ratio="aspect-[5/4]" className="rounded-3xl" />
        </div>
      </section>

      {/* 06 CHALLENGES */}
      <section className="container-x py-24">
        <SectionHead eyebrow="Have a project challenge?" title="Stuck on something? Start here." />
        <div className="mt-12 divide-y hairline border-y hairline">
          {CHALLENGES.map(([q, a, href]) => (
            <Reveal key={q}>
              <Link href={href} className="group grid gap-3 py-8 md:grid-cols-2 md:gap-12">
                <p className="text-2xl leading-snug tracking-tight">&ldquo;{q}&rdquo;</p>
                <p className="flex items-start justify-between gap-6 text-slate-soft"><span>{a}</span><ArrowRight className="mt-1 shrink-0 transition-transform group-hover:translate-x-1" size={20} aria-hidden /></p>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 07 FEATURED + LATEST PROJECTS */}
      <section className="container-x pb-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHead eyebrow="Featured projects" title="Projects worth exploring." />
          <div className="flex flex-wrap items-center gap-5">
            <ArrowLink href="/projects">Browse all projects</ArrowLink>
            <ArrowLink href="/project-topics">Search the supplied topic bank</ArrowLink>
          </div>
        </div>
        {featuredItems.length > 0 ? (
          <FeaturedProjectShowcase projects={featuredItems} />
        ) : (
          <p className="mt-10 rounded-2xl border border-dashed hairline p-8 text-slate-soft">{featured.ok ? "Featured projects will appear here once they are published." : "Projects are temporarily unavailable. Please check back shortly."}</p>
        )}
        {latestItems.length > 0 && (
          <>
            <h3 className="mt-20 text-2xl">Recently added</h3>
            <div className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{latestItems.slice(0, 3).map((p) => <ProjectCard key={p.slug} p={p} />)}</div>
          </>
        )}
      </section>

      {/* 08 DEMONSTRATIONS */}
      <section className="on-dark bg-navy py-24 text-white">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <SectionHead dark eyebrow="Interactive demonstrations" title="Inspect the hardware before you build it." lead="Projects with a 3D model published by our team can be rotated, zoomed and inspected right in the browser." />
            <div className="mt-8"><Link href="/showcase" className="btn btn-primary">Open the showcase</Link></div>
          </div>
          <div className="aspect-[4/3] overflow-hidden rounded-3xl"><HeroStage /></div>
        </div>
      </section>

      {/* 09 DOMAINS */}
      <section className="container-x py-24">
        <SectionHead eyebrow="Engineering domains" title="Find your field." />
        <DomainTabs domains={domains} />
        {branches.length > 0 && (
          <p className="mt-10 text-sm text-slate-soft">Also browse by branch: {branches.slice(0, 8).map((b, i) => (<span key={b.slug}>{i > 0 && " · "}<Link className="underline underline-offset-4 hover:text-ink" href={`/branches/${b.slug}`}>{b.name}</Link></span>))}</p>
        )}
      </section>

      {/* 10 DELIVERABLES */}
      <section className="border-y hairline bg-ivory py-20">
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <SectionHead eyebrow="What you receive" title="Support that goes beyond the code." lead="Availability depends on the project; details are confirmed when you discuss your requirements." />
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {DELIVERABLES.map((d) => (<li key={d} className="flex items-center gap-3 border-b hairline py-3"><Check size={16} className="text-cobalt" aria-hidden />{d}</li>))}
          </ul>
        </div>
      </section>

      {/* 11 PROCESS */}
      <section className="container-x py-24">
        <SectionHead eyebrow="How it works" title="Six steps from idea to viva." />
        <ProcessTimeline steps={PROCESS} />
      </section>

      {/* 12 CUSTOM CTA */}
      <section className="container-x pb-24">
        <div className="on-dark relative overflow-hidden rounded-[2rem] bg-cobalt p-10 text-white md:p-16">
          <h2 className="h2 max-w-2xl">Have an idea of your own?</h2>
          <p className="mt-5 max-w-xl text-lg text-white/80">Share your project requirements with us. Tell us what you want to build and what your college or guide expects.</p>
          <Link href="/custom-project" className="btn mt-8 bg-white text-ink hover:bg-white/90">Build Your Project Brief <ArrowRight size={18} aria-hidden /></Link>
        </div>
      </section>

      {/* 13 EXPERIENCES — only real testimonials */}
      {testimonials.length > 0 && (
        <section className="container-x pb-24">
          <SectionHead eyebrow="Student experiences" title="In their words." />
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {testimonials.slice(0, 3).map((t, i) => (
              <figure key={t.id ?? i} className="rounded-2xl border hairline bg-ivory p-7"><blockquote className="leading-relaxed">&ldquo;{t.quote}&rdquo;</blockquote><figcaption className="mt-5 text-sm text-slate-soft">{t.name}{t.role ? `, ${t.role}` : ""}</figcaption></figure>
            ))}
          </div>
        </section>
      )}

      {/* 14 KNOWLEDGE */}
      {articles.length > 0 && (
        <section className="container-x pb-24">
          <div className="flex flex-wrap items-end justify-between gap-6"><SectionHead eyebrow="Knowledge centre" title="Ideas, guides and topics." /><ArrowLink href="/knowledge">All articles</ArrowLink></div>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {articles.map((a) => (
              <article key={a.slug}><Link href={`/articles/${a.slug}`} className="group block">{a.imageUrl && <Photo src={a.imageUrl} alt={a.title} sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" ratio="aspect-[16/10]" className="rounded-2xl" />}<h3 className={`${a.imageUrl ? "mt-4" : "border-t hairline pt-5"} text-xl group-hover:underline group-hover:underline-offset-4`}>{a.title}</h3>{a.excerpt && <p className="mt-2 line-clamp-2 text-slate-soft">{a.excerpt}</p>}</Link></article>
            ))}
          </div>
        </section>
      )}

      {/* 15 FAQ */}
      {faqs.length > 0 && (
        <section className="container-x pb-24">
          <SectionHead eyebrow="FAQ" title="Questions students ask." />
          <div className="mt-10 max-w-4xl"><FaqList faqs={faqs.slice(0, 8)} /></div>
          <JsonLd data={faqJsonLd(faqs.slice(0, 8))} />
        </section>
      )}

      {/* 16 FINAL BRIEF */}
      <section id="brief" className="border-t hairline bg-ivory py-24">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <SectionHead eyebrow="Project brief" title="Tell us what you want to build." lead="Share a few details and we will come back to you with technical guidance." />
          <EnquiryForm branches={branches} domains={domainsR.ok ? domainsR.data : []} />
        </div>
      </section>
    </>
  );
}
