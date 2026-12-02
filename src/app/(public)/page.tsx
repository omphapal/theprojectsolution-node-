import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import topicIndex from "@/data/project-topics.json";
import HeroDeck from "@/components/home/HeroDeck";
import TrackExplorer from "@/components/home/TrackExplorer";
import FaqList from "@/components/ui/Faq";
import { JsonLd, SectionHead } from "@/components/ui/Bits";
import { getCatalogue } from "@/lib/projects-data";
import { toDiscovery } from "@/lib/catalogue";
import { GROUPS, TECH } from "@/lib/tech";
import { GUIDES, STAGES } from "@/lib/guides";
import { DEGREES, PROCESS, PROJECT_SUPPORT } from "@/lib/site";
import { listFaqs, listTestimonials } from "@/lib/api/services";
import { faqJsonLd, meta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = meta({
  title: "Final-Year Project Ideas, Guidance & Technology Explorer",
  description: "Explore final-year engineering projects in Android, Python, Web, AI/ML, IoT and Blockchain. Find a project that fits your branch, learn the technology and prepare for your viva.",
  path: "/",
});

const DECK = ["women-safety-app-live-location", "fruit-disease-detection-cnn", "smart-irrigation-system-esp32"];

export default async function Home() {
  const [{ items }, faqR, testiR] = await Promise.all([getCatalogue(), listFaqs(), listTestimonials()]);
  const discovery = toDiscovery(items);
  const deck = DECK.map((s) => discovery.find((p) => p.slug === s)).filter((p): p is NonNullable<typeof p> => !!p);
  const faqs = faqR.ok ? faqR.data : [];
  const testimonials = testiR.ok ? testiR.data : [];
  const techCount = (slug: string) => discovery.filter((p) => p.techSlugs.includes(slug)).length;
  const topicCats = Object.entries(topicIndex.reduce<Record<string, number>>((acc, t) => { t.categories.forEach((c) => { acc[c] = (acc[c] ?? 0) + 1; }); return acc; }, {})).sort((a, b) => b[1] - a[1]);
  const sampleTopics = topicIndex.filter((_, i) => i % 23 === 0).slice(0, 26);

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="container-x grid items-center gap-10 pb-16 pt-10 md:pt-14 lg:min-h-[calc(100dvh-var(--header-h))] lg:grid-cols-[1.08fr_1fr] lg:gap-6 lg:pb-20">
          <div>
            <p className="t-meta enter flex flex-wrap items-center gap-x-3 gap-y-1 text-plum">
              <span className="rounded-md bg-plum-soft px-2 py-1 font-medium">Final-year project discovery</span>
              <span className="text-muted">{DEGREES.join(" · ")}</span>
            </p>
            <h1 className="t-display enter enter-1 mt-6">
              Ideas become projects. Projects become <span className="ink-mark">possibilities.</span>
            </h1>
            <p className="t-lead enter enter-2 mt-6">
              Explore technology, discover meaningful project ideas, understand real implementations and build something you can confidently present.
            </p>
            <form action="/projects" role="search" className="enter enter-3 mt-8 flex max-w-xl items-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-card p-1.5 shadow-[0_14px_30px_-22px_rgba(36,29,43,.5)] focus-within:border-plum">
              <Search size={19} className="ml-3 shrink-0 text-muted" aria-hidden />
              <label htmlFor="hero-q" className="sr-only">Search projects</label>
              <input id="hero-q" name="q" type="search" placeholder="Search a project, technology or branch" className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
              <button className="btn btn-primary shrink-0">Search</button>
            </form>
            <p className="enter enter-3 mt-3 text-sm text-muted">
              Try{" "}
              {["ESP32", "face recognition", "Android", "machine learning"].map((q, i) => (
                <span key={q}>{i > 0 && ", "}<Link href={`/projects?q=${encodeURIComponent(q)}`} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">{q}</Link></span>
              ))}
            </p>
            <div className="enter enter-4 mt-8 flex flex-wrap gap-3">
              <Link href="/projects" className="btn btn-ink">Explore projects <ArrowRight size={18} aria-hidden /></Link>
              <Link href="/finder" className="btn btn-ghost">Find my project</Link>
              <Link href="/technologies" className="btn btn-ghost">Discover technologies</Link>
            </div>
          </div>
          <HeroDeck items={deck} />
        </div>
      </section>

      {/* START WHERE YOU ARE */}
      <section className="border-y border-line bg-card" aria-labelledby="start-heading">
        <div className="container-x py-14 md:py-20">
          <h2 id="start-heading" className="t-h2 max-w-2xl">Wherever you are in your project, start here.</h2>
          <ol className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
            {[
              { n: "No topic yet", q: "“I don’t know what to build.”", a: "Answer six questions about your branch, skills and interests. The Project Finder explains why each project fits.", href: "/finder", cta: "Open the Project Finder", c: "bg-plum-soft" },
              { n: "Have a topic", q: "“I have an idea, but where do I begin?”", a: "Browse 668 topic ideas in the Idea Lab, or share your own idea and what your guide expects.", href: "/project-topics", cta: "Visit the Idea Lab", c: "bg-saffron-soft" },
              { n: "Building now", q: "“My review and viva are coming up.”", a: "Short guides on reports, PPTs, demos and viva questions — plus a checklist that tracks your progress.", href: "/learn", cta: "Go to the Learning Hub", c: "bg-emerald-soft" },
            ].map((s) => (
              <li key={s.n} className="bg-card">
                <Link href={s.href} className="group flex h-full flex-col p-6 md:p-8">
                  <span className={`t-meta w-fit rounded-md px-2 py-1 font-medium text-ink ${s.c}`}>{s.n}</span>
                  <p className="mt-5 font-display text-2xl font-semibold leading-tight tracking-tight">{s.q}</p>
                  <p className="mt-3 text-ink-2">{s.a}</p>
                  <span className="mt-auto pt-6 font-semibold text-plum group-hover:underline group-hover:underline-offset-4">{s.cta} →</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* TRACKS */}
      <section className="container-x section" aria-labelledby="tracks-heading">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <SectionHead id="tracks-heading" eyebrow={`${items.length} projects in the catalogue`} title="Pick a track. See what students build." lead="Every project lists its real technology stack, key features and what you receive — open one to see what you'd learn and need." />
        </div>
        <TrackExplorer items={discovery} />
      </section>

      {/* TECHNOLOGY WALL */}
      <section className="night on-dark" aria-labelledby="tech-heading">
        <div className="container-x section">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:items-start">
            <div className="lg:sticky lg:top-28">
              <SectionHead dark id="tech-heading" eyebrow="Technology explorer" title="Learn the stack before you pick the project." lead="Each technology page explains what it is, what you'll learn, what to install and what examiners ask — with the projects that use it." />
              <Link href="/technologies" className="btn mt-8 bg-saffron text-ink hover:bg-[#f0c75a]">Explore all technologies</Link>
            </div>
            <div className="space-y-8">
              {GROUPS.map((g) => (
                <div key={g}>
                  <p className="t-meta mb-3 text-white/55">{g}</p>
                  <ul className="flex flex-wrap gap-2">
                    {TECH.filter((t) => t.group === g).map((t) => {
                      const n = techCount(t.slug);
                      return (
                        <li key={t.slug}>
                          <Link href={`/technologies/${t.slug}`} className="group inline-flex min-h-12 items-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] px-4 transition-colors hover:border-saffron hover:bg-white/[0.08]">
                            <span className="font-display text-lg font-semibold">{t.name}</span>
                            {n > 0 && <span className="t-meta rounded bg-white/10 px-1.5 py-0.5 text-white/75">{n}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <p className="text-sm text-white/60">Numbers show how many catalogue projects list that technology.</p>
            </div>
          </div>
        </div>
      </section>

      {/* WHAT YOU GET + HOW IT WORKS */}
      <section className="container-x section" aria-labelledby="support-heading">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <SectionHead id="support-heading" eyebrow="How it works" title="From topic to viva, in three steps." />
            <ol className="relative mt-10 space-y-8 border-l-2 border-dashed border-line-strong pl-8">
              {PROCESS.map((s, i) => (
                <li key={s.title} className="relative">
                  <span className="absolute -left-[2.85rem] grid h-9 w-9 place-items-center rounded-full border-2 border-plum bg-paper font-mono text-sm font-medium text-plum">{i + 1}</span>
                  <h3 className="t-h3">{s.title}</h3>
                  <p className="mt-1.5 text-ink-2">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="sheet grid-paper p-6 md:p-8">
            <p className="t-meta text-muted">What you get with every project</p>
            <ul className="mt-5 divide-y divide-line">
              {PROJECT_SUPPORT.map((s) => (
                <li key={s.title} className="flex gap-4 py-4">
                  <span className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-plum text-xs font-bold text-white" aria-hidden>✓</span>
                  <span><span className="block font-display text-lg font-semibold">{s.title}</span><span className="text-ink-2">{s.text}</span></span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">Exact deliverables are listed on each project page and confirmed when you enquire.</p>
          </div>
        </div>
      </section>

      {/* LEARNING HUB */}
      <section className="border-y border-line bg-card" aria-labelledby="learn-heading">
        <div className="container-x section">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHead id="learn-heading" eyebrow="Learning Hub" title="Short guides for every stage of the year." />
            <Link href="/checklist" className="btn btn-ghost">Track your progress with the checklist</Link>
          </div>
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STAGES.map((s, i) => (
              <div key={s.key}>
                <p className="t-meta text-plum">Stage {i + 1}</p>
                <h3 className="t-h3 mt-1">{s.label}</h3>
                <ul className="mt-4 space-y-1 border-t border-line pt-3">
                  {GUIDES.filter((g) => g.stage === s.key).map((g) => (
                    <li key={g.slug}><Link href={`/learn/${g.slug}`} className="flex min-h-11 items-start justify-between gap-3 py-1.5 hover:text-plum"><span className="font-medium leading-snug">{g.title.replace(/^How to /, "").replace(/^./, (c) => c.toUpperCase())}</span><span className="t-meta shrink-0 pt-0.5 text-muted">{g.minutes}m</span></Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* IDEA LAB */}
      <section className="section overflow-hidden" aria-labelledby="ideas-heading">
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-center [&>*]:min-w-0">
          <div>
            <SectionHead id="ideas-heading" eyebrow={`Idea Lab · ${topicIndex.length} topic ideas`} title="Need inspiration? Start from a real-world problem." lead="Topic titles from our final-year topic lists, grouped by problem area and technology. Pick one as a starting point and shape it with your guide." />
            <ul className="mt-7 flex flex-wrap gap-2">
              {topicCats.slice(0, 10).map(([c, n]) => (
                <li key={c}><Link href={`/project-topics?category=${encodeURIComponent(c)}`} className="chip">{c} <span className="t-meta text-muted">{n}</span></Link></li>
              ))}
            </ul>
            <Link href="/project-topics" className="btn btn-ink mt-8">Open the Idea Lab</Link>
          </div>
          <div className="relative -mx-4 space-y-3 sm:mx-0" aria-label="Sample topic ideas">
            {[0, 1, 2].map((row) => (
              <div key={row} className="marquee overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
                <ul className="marquee-track flex gap-3" style={{ animationDirection: row % 2 ? "reverse" : "normal", animationDuration: `${70 + row * 15}s` }}>
                  {[...sampleTopics.slice(row * 8, row * 8 + 9), ...sampleTopics.slice(row * 8, row * 8 + 9)].map((t, i) => (
                    <li key={`${t.id}-${i}`} aria-hidden={i >= 9 ? true : undefined} className="sheet shrink-0 px-4 py-3 text-[0.95rem] font-medium">{t.title.replace(/\.$/, "")}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS — only when published by the admin */}
      {testimonials.length > 0 && (
        <section className="container-x pb-20" aria-labelledby="voices-heading">
          <SectionHead id="voices-heading" title="From students who built with us." />
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {testimonials.slice(0, 3).map((t, i) => (
              <figure key={t.id ?? i} className="sheet p-6"><blockquote className="leading-relaxed">“{t.quote}”</blockquote><figcaption className="mt-4 text-sm text-muted">{t.name}{t.role ? `, ${t.role}` : ""}</figcaption></figure>
            ))}
          </div>
        </section>
      )}

      {/* FAQ — only when published */}
      {faqs.length > 0 && (
        <section className="container-x pb-20" aria-labelledby="faq-heading">
          <SectionHead id="faq-heading" title="Questions students ask." />
          <div className="mt-8 max-w-3xl"><FaqList faqs={faqs.slice(0, 6)} /></div>
          <JsonLd data={faqJsonLd(faqs.slice(0, 6))} />
        </section>
      )}
    </>
  );
}
