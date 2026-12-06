import Link from "next/link";
import { ArrowUpRight, ArrowRight, Radio } from "lucide-react";
import Hero from "@/components/home/Hero";
import LabGallery, { type GalleryItem } from "@/components/home/LabGallery";
import Journey, { type JourneyStep } from "@/components/home/Journey";
import Showcase from "@/components/home/Showcase";
import GatedProjects from "@/components/access/GatedProjects";
import ProjectVisual from "@/components/projects/ProjectVisual";
import FaqList from "@/components/ui/Faq";
import { JsonLd } from "@/components/ui/Bits";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { getCatalogueProject, getCatalogueShape, getCounts } from "@/lib/projects-data";
import { THEMES, TRACKS, countScope, previewsFor, profileOf, themeName, trackOf } from "@/lib/catalogue";
import { GROUPS, TECH } from "@/lib/tech";
import { GUIDES, STAGES } from "@/lib/guides";
import { BRANCHES } from "@/lib/site";
import { getSiteContent, listFaqs, listTestimonials } from "@/lib/api/services";
import { Promotions, safeHref } from "@/components/site/SiteContent";
import { faqJsonLd, meta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = meta({
  title: "Final-Year Projects, Ideas & Technology Explorer",
  description: "IoT & embedded, robotics, AI/ML, Android, Python and Web final-year projects. Explore 680+ projects and ideas, customize one for your college and chat with us on WhatsApp.",
  path: "/",
});

const FEATURED = ["smart-irrigation-system-esp32", "women-safety-app-live-location", "face-recognition-attendance-system", "heart-disease-prediction-ml", "blockchain-certificate-verification", "ecommerce-website-mern"];
/** IoT showcase: the three detailed IoT builds, then ideas chosen to show the breadth of themes. */
const IOT_SHOWCASE = ["smart-irrigation-system-esp32", "iot-home-automation", "iot-smart-parking-system"];
const IOT_THEMES = ["smart-agriculture", "smart-home", "health-monitoring", "personal-safety", "environmental", "robotics", "industrial", "smart-energy", "smart-campus", "security", "vehicle", "disaster"];
const GALLERY: GalleryItem[] = [
  { photo: "robot-arm", track: "robotics", title: "Robotic hand with servo motors", text: "Servos, a microcontroller and careful wiring — the core of a robotics build.", learn: { href: "/technologies/arduino", label: "Learn Arduino" } },
  { photo: "arduino-dht11", track: "iot", title: "Arduino with a DHT11 sensor", text: "Read temperature and humidity, then push it to an app or dashboard.", learn: { href: "/technologies/sensors", label: "Sensors guide" } },
  { photo: "raspberry-pi-lights", track: "embedded", title: "Raspberry Pi", text: "A tiny Linux computer for vision, automation and edge AI.", learn: { href: "/technologies/raspberry-pi", label: "Learn Raspberry Pi" } },
  { photo: "line-follower", track: "robotics", title: "Line-following robot", text: "IR sensors read the track while firmware steers the motors." },
  { photo: "drone-prototype", track: "robotics", title: "Quadcopter prototype", text: "Frames, motors and a flight controller — a serious hardware challenge." },
  { photo: "home-lab", track: "embedded", title: "An electronics workbench", text: "Tools, parts and a laptop — set up once, build all year.", learn: { href: "/learn/set-up-your-environment", label: "Setup guide" } },
  { photo: "code-monitor", track: "ai-ml", title: "The code behind it", text: "Python, Java and JavaScript power the software side of every project.", learn: { href: "/technologies", label: "Technology explorer" } },
];
const JOURNEY: JourneyStep[] = [
  { title: "Pick or request a topic", text: "Choose from the catalogue, customize a project to your college, or share your own idea.", art: "discovery" },
  { title: "Review the demo & customise", text: "See how it works and agree the changes your college or guide expects.", photo: "phone-hand-2" },
  { title: "Set up on your laptop", text: "Get the source code — and models where used — running on your own machine.", photo: "coding-laptop" },
  { title: "Black book, synopsis & PPT", text: "Report and presentation prepared to your university format.", photo: "code-monitor" },
  { title: "Viva Preparation & Guide Revisions", text: "Preparation for your viva, plus the changes your guide asks for.", art: "viva" },
];

export default async function Home() {
  // The catalogue is locked: the server renders real counts and art from records that carry no names.
  // Project lists on this page are named only in a browser whose visitor has submitted the short form.
  const [{ items }, { project: flagship }, faqR, testiR, site] = await Promise.all([getCatalogueShape(), getCatalogueProject("smart-irrigation-system-esp32"), listFaqs(), listTestimonials(), getSiteContent()]);
  const st = site.settings;
  const cta = (label?: string, url?: string) => (label && safeHref(url) ? { label, url: safeHref(url)! } : undefined);
  const heroCopy = { eyebrow: st.heroEyebrow, title: st.heroTitle, lead: st.heroLead, primary: cta(st.primaryCtaLabel, st.primaryCtaUrl), secondary: cta(st.secondaryCtaLabel, st.secondaryCtaUrl) };
  const counts = await getCounts(items);
  const iotScope = { track: ["iot", "embedded"] };
  const iotCount = (counts.domains.iot ?? 0) + (counts.domains.embedded ?? 0);
  const faqs = faqR.ok ? faqR.data : [];
  const testimonials = testiR.ok ? testiR.data : [];
  const tracks = Object.values(TRACKS).filter((t) => (counts.domains[t.key] ?? 0) > 0);
  const techCount = (slug: string) => countScope(items, { tech: slug }).total;
  const ideaThemes = countScope(items, { kind: "topic" }).themes;
  const themeRows = [THEMES.slice(0, 6), THEMES.slice(6)];

  return (
    <>
      <Hero preview={flagship ? { slug: flagship.slug, title: flagship.title, category: flagship.category, technologies: flagship.technologies, points: [flagship.abstract ?? "", ...flagship.themes.map(themeName)].filter(Boolean), color: trackOf(flagship.domain).color } : undefined}
        stats={{ projects: counts.total - counts.ideas, tracks: tracks.length, topics: counts.ideas, guides: GUIDES.length, iot: iotCount }} copy={heroCopy} />

      {/* DISCOVERY BAND — overlaps the hero */}
      <section id="discover" aria-labelledby="discover-h" className="container-x relative z-20 mt-10 scroll-mt-28">
        <div className="card p-5 sm:p-7">
          <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <h2 id="discover-h" className="font-display text-xl font-bold sm:text-2xl">Jump straight to what fits you</h2>
              <p className="mt-1 text-sm text-ink-2">{counts.total} projects and ideas · {tracks.length} domains · software and hardware</p>
            </div>
            <Link href="/custom-project" className="btn btn-primary">Customize My Project</Link>
          </div>
          <div className="relative z-10 mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="t-meta mb-2 text-muted">By domain</p>
              <ul className="flex flex-wrap gap-2">
                {tracks.map((t) => (
                  <li key={t.key}><Link href={`/projects?track=${t.key}`} className="chip !bg-white"><span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}<span className="t-meta text-muted">{counts.domains[t.key]}</span></Link></li>
                ))}
              </ul>
            </div>
            <div>
              <p className="t-meta mb-2 text-muted">By branch or build</p>
              <ul className="flex flex-wrap gap-2">
                {BRANCHES.slice(0, 3).map((b) => <li key={b}><Link href={`/projects?branch=${encodeURIComponent(b)}`} className="chip !bg-white">{b}</Link></li>)}
                <li><Link href="/projects?build=hardware" className="chip !bg-white">Hardware + software</Link></li>
                <li><Link href="/projects?build=software" className="chip !bg-white">Software only</Link></li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* IOT & EMBEDDED — the catalogue's lead domain */}
      <section aria-labelledby="iot-h" className="container-x section">
        <div className="stage grain on-dark relative isolate overflow-hidden rounded-[32px] p-6 sm:p-10 lg:p-14">
          <div className="relative z-10 grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="min-w-0">
              <p className="t-kicker text-white/60"><Radio size={14} className="mr-1 inline" aria-hidden />IoT &amp; Embedded Systems</p>
              <h2 id="iot-h" className="t-h2 mt-4">Explore IoT &amp; Embedded Projects <span className="em">you can wire, code and demo.</span></h2>
              <p className="mt-5 max-w-md text-white/70">{iotCount} IoT and embedded projects and ideas — ESP32, Arduino, Raspberry Pi, NodeMCU, GSM/GPS, RFID and sensors — plus {counts.domains.robotics ?? 0} robotics builds.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/projects?track=iot&track=embedded" className="btn btn-primary">Browse {iotCount} IoT projects <ArrowRight size={17} aria-hidden /></Link>
                <Link href="/finder?domain=iot" className="btn btn-glass">Find my IoT project</Link>
              </div>
              <ul className="mt-10 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="IoT themes">
                {IOT_THEMES.map((th) => (
                  <li key={th} className="min-w-0">
                    <Link href={`/projects?track=iot&track=embedded&theme=${th}`} className="group flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-white/12 bg-white/[.04] px-3.5 py-2 transition-colors hover:border-white/60 hover:bg-white/[.08]">
                      <span className="min-w-0 text-[0.92rem] font-medium leading-tight [overflow-wrap:anywhere]">{THEMES.find((t) => t.slug === th)?.name}</span>
                      <span className="t-num shrink-0 text-lg text-ember-light">{counts.iotThemes[th] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0">
              <GatedProjects layout="dark" count={iotCount} label="IoT & Embedded projects" domain="iot" previews={previewsFor(items, iotScope, 4)}
                slugs={IOT_SHOWCASE} scope={{ ...iotScope, kind: "topic" }} limit={6} />
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED BENTO */}
      <section aria-labelledby="featured-h" className="container-x section">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="t-kicker text-muted">Featured projects</p>
            <h2 id="featured-h" className="t-h2 mt-3">Projects you can <span className="text-grad-brand">build, explain and present.</span></h2>
          </div>
          <Link href="/projects" className="btn btn-ghost">See all {counts.total} projects <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
        <div className="mt-12">
          <GatedProjects layout="bento" count={counts.total} label="projects and ideas" previews={previewsFor(items, {}, 6)} slugs={FEATURED} limit={6} />
        </div>
      </section>

      {/* TRACK INDEX — editorial list; a graded photo follows the hovered row */}
      <section aria-labelledby="tracks-h" className="container-x pb-28">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <div>
            <p className="t-kicker text-muted">Tracks</p>
            <h2 id="tracks-h" className="t-h2 mt-4">{tracks.length} domains. <span className="em">Pick the one that excites you.</span></h2>
          </div>
          <p className="t-lead lg:justify-self-end">Every domain lists real catalogue projects and ideas, the technologies they name and whether they need hardware — so you can compare before you commit.</p>
        </div>
        <ol className="mt-14 border-t border-line-strong">
          {tracks.map((t, i) => {
            const c = countScope(items, { track: [t.key] });
            const lead = previewsFor(items, { track: [t.key] }, 1)[0];
            return (
              <li key={t.key}>
                <Link href={`/projects?track=${t.key}`} className="group relative grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 gap-y-1 border-b border-line-strong py-6 transition-colors sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:py-8">
                  <span className="t-num col-start-1 row-start-1 text-xl text-muted transition-colors group-hover:text-violet sm:text-2xl">{String(i + 1).padStart(2, "0")}</span>
                  <span className="col-start-2 row-start-1 flex min-w-0 items-center gap-3">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
                    <span className="text-[clamp(1.5rem,3.2vw,2.6rem)] font-medium leading-[1.05] tracking-[-0.04em] [overflow-wrap:anywhere] transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:translate-x-2">{t.label}</span>
                  </span>
                  <span className="col-start-2 line-clamp-2 text-sm text-muted sm:col-start-3 sm:row-start-1 sm:pr-8">{[c.total - c.ideas ? `${c.total - c.ideas} full projects` : "", c.ideas ? `${c.ideas} project ideas` : ""].filter(Boolean).join(" · ")}{profileOf({ technologies: [], domain: t.key }).hardware ? " · hardware + software" : ""}</span>
                  <span className="col-start-3 row-start-1 flex items-center gap-3 sm:col-start-4">
                    <span className="t-meta hidden text-muted sm:inline">{c.total}</span>
                    <span className="grid h-10 w-10 place-items-center rounded-full border border-line-strong transition-colors group-hover:border-violet group-hover:bg-violet group-hover:text-white"><ArrowUpRight size={16} aria-hidden /></span>
                  </span>
                  <span aria-hidden className="photo-frame pointer-events-none absolute right-24 top-1/2 z-10 hidden h-40 w-56 -translate-y-1/2 rotate-[-3deg] scale-90 opacity-0 shadow-[0_30px_60px_-30px_rgba(25,19,31,.6)] transition-[opacity,transform] duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:rotate-0 group-hover:scale-100 group-hover:opacity-100 xl:block">
                    {lead && <ProjectVisual slug={`track-${t.key}`} domain={lead.domain} visual={lead.visual} />}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <LabGallery items={GALLERY} counts={counts.domains} />

      {/* TECHNOLOGY EXPLORER — a quiet index of the stack */}
      <section aria-labelledby="tech-h" className="section">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="t-kicker text-muted">Technology explorer</p>
              <h2 id="tech-h" className="t-h2 mt-4">Learn the stack <span className="em">before you pick the project.</span></h2>
              <p className="t-lead mt-5">What it is, what to install, what examiners ask — and which projects use it.</p>
            </div>
            <Link href="/technologies" className="btn btn-ghost">All {TECH.length} technologies <ArrowRight size={17} aria-hidden /></Link>
          </div>
          <div className="mt-14 grid border-l border-t border-line sm:grid-cols-2 lg:grid-cols-4">
            {GROUPS.map((g) => (
              <div key={g} className="border-b border-r border-line p-6">
                <p className="t-meta text-muted">{g}</p>
                <ul className="mt-4 space-y-0.5">
                  {TECH.filter((t) => t.group === g).map((t) => {
                    const n = techCount(t.slug);
                    return (
                      <li key={t.slug}>
                        <Link href={`/technologies/${t.slug}`} className="group flex min-h-10 items-center justify-between gap-3 py-1 font-medium">
                          <span className="transition-colors group-hover:text-violet">{t.name}</span>
                          {n > 0 && <span className="t-meta text-muted" title={`${n} catalogue project${n === 1 ? "" : "s"}`}>{n}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <div className="flex flex-col justify-end border-b border-r border-line bg-paper-2/60 p-6">
              <p className="text-sm text-muted">Numbers show how many catalogue projects list each technology.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CUSTOMIZE TEASER — dark stage, glass question card */}
      <section aria-labelledby="finder-h" className="container-x">
        <div className="stage grain on-dark relative isolate overflow-hidden rounded-[32px] p-6 sm:p-10 lg:p-16">
          <div className="relative z-10 grid gap-12 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div className="min-w-0">
              <p className="t-kicker text-white/60">Unlock Projects</p>
              <h2 id="finder-h" className="t-h2 mt-4">Tell us your requirements. <span className="em">We match — or build — the project.</span></h2>
              <p className="mt-5 max-w-md text-white/70">Domain, course, hardware or software, deadline and college rules. Recommendations come from our real catalogue and explain why each one fits.</p>
            </div>
            <div className="glass min-w-0 p-5 sm:p-7" data-spotlight>
              <p className="relative z-10 t-meta text-white/55">Step 1 of 7</p>
              <p className="relative z-10 mt-2 text-2xl font-medium tracking-tight">Which domain is your project in?</p>
              <ul className="relative z-10 mt-6 grid gap-2 sm:grid-cols-2">
                {["iot", "robotics", "ai-ml", "android", "python", "web"].map((k) => (
                  <li key={k} className="min-w-0"><Link href={`/finder?domain=${k}`} className="group flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/[.04] px-4 font-medium transition-colors hover:border-white hover:bg-white hover:text-ink"><span className="min-w-0 [overflow-wrap:anywhere]">{TRACKS[k].label}{k === "iot" && <span className="t-meta ml-2 text-ember-light group-hover:text-ember-ink">Recommended</span>}</span><ArrowRight size={16} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /></Link></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <Journey steps={JOURNEY} />

      <Showcase id="topic-h" art="discovery" step="Step 01 · Pick or request a topic"
        title={<>Pick or request <span className="em">a topic</span></>}
        text="Choose from the catalogue, customize a project to your college, or share your own idea."
        points={[`Browse ${counts.total} catalogue projects and ideas across ${tracks.length} domains, IoT first`, "Customize scope, hardware and deliverables to your college guidelines", "Have your own idea? Share it and we plan it with you"]}
        primary={{ label: "Customize My Project", href: "/custom-project" }} secondary={{ label: "Explore projects", href: "/projects" }} />

      <Showcase id="viva-h" art="viva" flip step="Step 05 · Viva Preparation & Guide Revisions"
        title={<>Viva Preparation &amp; <span className="em">Guide Revisions</span></>}
        text="Walk into your viva knowing your project inside out: the questions examiners ask, a presentation that tells the story, and the changes your guide requests."
        points={["Viva questions matched to your project’s technology stack", "Slides and report prepared to your university format", "Changes your guide asks for, discussed and made with you"]}
        primary={{ label: "Read the viva guide", href: "/learn/viva-preparation" }} secondary={{ label: "Project checklist", href: "/checklist" }} />

      {/* LEARNING HUB — four stages as editorial columns */}
      <section aria-labelledby="learn-h" className="container-x pb-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="t-kicker text-muted">Learning Hub</p>
            <h2 id="learn-h" className="t-h2 mt-4">Guides for every stage — <span className="em">free.</span></h2>
          </div>
          <Link href="/checklist" className="btn btn-ghost">Track progress with the checklist</Link>
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-[24px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((s, i) => (
            <div key={s.key} className={`p-6 ${i === 3 ? "bg-violet-soft" : "bg-card"}`}>
              <p className="flex items-baseline justify-between"><span className="t-meta text-muted">Stage</span><span className="t-num text-4xl text-violet">{i + 1}</span></p>
              <h3 className="t-h3 mt-6">{s.label}</h3>
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {GUIDES.filter((g) => g.stage === s.key).map((g) => (
                  <li key={g.slug}><Link href={`/learn/${g.slug}`} className="group flex min-h-12 items-start justify-between gap-3 py-3"><span className="leading-snug transition-colors group-hover:text-violet">{g.title.replace(/^How to /, "").replace(/^./, (c) => c.toUpperCase())}</span><span className="t-meta shrink-0 pt-0.5 text-muted">{g.minutes} min</span></Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* IDEA LAB */}
      <section aria-labelledby="ideas-h" className="overflow-hidden pb-24">
        <div className="container-x flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="t-kicker text-muted">Idea Lab · {counts.ideas} project ideas</p>
            <h2 id="ideas-h" className="t-h2 mt-4">Start from a <span className="em">real-world problem.</span></h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/projects?kind=topic" className="btn btn-ink">Browse all ideas</Link>
            <WhatsAppCTA ctx={{ kind: "customise" }} label="Turn my idea into a project" variant="ghost" />
          </div>
        </div>
        <div className="mt-10 space-y-3">
          {themeRows.map((row, r) => (
            <div key={r} className="marquee overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
              <ul className="marquee-track flex gap-3" aria-label={r === 0 ? "Idea themes" : undefined} style={{ animationDirection: r % 2 ? "reverse" : "normal", animationDuration: `${60 + r * 15}s` }}>
                {[...row, ...row, ...row].map((th, i) => (
                  <li key={`${th.slug}-${i}`} aria-hidden={i >= row.length ? true : undefined} className="shrink-0">
                    <Link href={`/projects?kind=topic&theme=${th.slug}`} tabIndex={i >= row.length ? -1 : undefined} className="flex items-center gap-3 rounded-full border border-line-strong px-5 py-3 text-[0.95rem] transition-colors hover:border-ink">
                      {th.name}<span className="t-num text-sm text-violet">{ideaThemes[th.slug] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <Promotions items={site.promotions} />

      {testimonials.length > 0 && (
        <section className="container-x pb-20" aria-labelledby="voices-heading">
          <h2 id="voices-heading" className="t-h2">From students who built with us.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {testimonials.slice(0, 3).map((t, i) => (
              <figure key={t.id ?? i} className="card p-6"><blockquote className="leading-relaxed">“{t.quote}”</blockquote><figcaption className="mt-4 text-sm text-muted">{t.name}{t.role ? `, ${t.role}` : ""}</figcaption></figure>
            ))}
          </div>
        </section>
      )}

      {faqs.length > 0 && (
        <section className="container-x pb-12" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="t-h2">Questions students ask.</h2>
          <div className="mt-8 max-w-3xl"><FaqList faqs={faqs.slice(0, 6)} /></div>
          <JsonLd data={faqJsonLd(faqs.slice(0, 6))} />
        </section>
      )}
    </>
  );
}
