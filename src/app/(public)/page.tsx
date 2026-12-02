import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Cpu, Smartphone, Brain, Globe, Terminal, Link2 } from "lucide-react";
import topicIndex from "@/data/project-topics.json";
import Hero from "@/components/home/Hero";
import LabGallery, { type GalleryItem } from "@/components/home/LabGallery";
import Journey, { type JourneyStep } from "@/components/home/Journey";
import ProjectCard from "@/components/projects/ProjectCard";
import FaqList from "@/components/ui/Faq";
import { JsonLd } from "@/components/ui/Bits";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { getCatalogue } from "@/lib/projects-data";
import { TRACKS, toDiscovery } from "@/lib/catalogue";
import { GROUPS, TECH } from "@/lib/tech";
import { GUIDES, STAGES } from "@/lib/guides";
import { BRANCHES } from "@/lib/site";
import { PHOTOS, TRACK_PHOTOS } from "@/data/photos";
import { LEVELS } from "@/lib/finder";
import { listFaqs, listTestimonials } from "@/lib/api/services";
import { faqJsonLd, meta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = meta({
  title: "Final-Year Projects, Ideas & Technology Explorer",
  description: "Explore final-year engineering projects in Android, Python, Web, AI/ML, IoT and Blockchain. Find a project that fits your branch, learn the technology and chat with us on WhatsApp.",
  path: "/",
});

const FEATURED = ["women-safety-app-live-location", "smart-irrigation-system-esp32", "face-recognition-attendance-system", "heart-disease-prediction-ml", "blockchain-certificate-verification", "ecommerce-website-mern"];
const TRACK_ICON: Record<string, React.ReactNode> = {
  android: <Smartphone size={22} aria-hidden />, python: <Terminal size={22} aria-hidden />, web: <Globe size={22} aria-hidden />,
  "ai-ml": <Brain size={22} aria-hidden />, iot: <Cpu size={22} aria-hidden />, blockchain: <Link2 size={22} aria-hidden />,
};
const GALLERY: GalleryItem[] = [
  { photo: "robot-arm", title: "Robotic hand with servo motors", text: "Servos, a microcontroller and careful wiring — the core of a robotics build.", href: "/technologies/arduino", cta: "Learn Arduino", accent: "linear-gradient(90deg,#ff6a63,#f2508f)" },
  { photo: "line-follower", title: "Line-following robot", text: "IR sensors read the track while firmware steers the motors.", href: "/technologies/sensors", cta: "Sensors & actuators", accent: "linear-gradient(90deg,#22c7e8,#0f9d7a)" },
  { photo: "drone-prototype", title: "Quadcopter prototype", text: "Frames, motors and a flight controller — a serious hardware challenge.", href: "/project-topics?q=drone", cta: "6 drone topic ideas", accent: "linear-gradient(90deg,#f5c04e,#ff8a3d)" },
  { photo: "arduino-dht11", title: "Arduino with a DHT11 sensor", text: "Read temperature and humidity, then push it to an app or dashboard.", href: "/projects?track=iot", cta: "IoT projects", accent: "linear-gradient(90deg,#22c7e8,#3b6cff)" },
  { photo: "raspberry-pi-lights", title: "Raspberry Pi", text: "A tiny Linux computer for vision, automation and edge AI.", href: "/technologies/raspberry-pi", cta: "Learn Raspberry Pi", accent: "linear-gradient(90deg,#f2508f,#7b3fe4)" },
  { photo: "home-lab", title: "An electronics workbench", text: "Tools, parts and a laptop — set up once, build all year.", href: "/learn/set-up-your-environment", cta: "Environment setup guide", accent: "linear-gradient(90deg,#7b3fe4,#3b6cff)" },
  { photo: "code-monitor", title: "The code behind it", text: "Python, Java and JavaScript power the software side of every project.", href: "/technologies", cta: "Technology explorer", accent: "linear-gradient(90deg,#3b6cff,#22c7e8)" },
];
const JOURNEY: JourneyStep[] = [
  { title: "Pick or request a topic", text: "Choose from the catalogue, use the Project Finder, or share your own idea.", photo: "college-lab", color: "#ff6a63" },
  { title: "Review the demo & customise", text: "See how it works and agree the changes your college or guide expects.", photo: "phone-hand-2", color: "#f2508f" },
  { title: "Set up on your laptop", text: "Get the source code — and models where used — running on your own machine.", photo: "coding-laptop", color: "#7b3fe4" },
  { title: "Black book, synopsis & PPT", text: "Report and presentation prepared to your university format.", photo: "code-monitor", color: "#3b6cff" },
  { title: "Viva & guide revisions", text: "Preparation for your viva, plus the changes your guide asks for.", photo: "college-lab-2", color: "#22c7e8" },
];
const GROUP_GLOW: Record<string, string> = { Languages: "#3b6cff", Mobile: "#ff6a63", Web: "#22c7e8", "AI & Data": "#7b3fe4", "Hardware & IoT": "#0f9d7a", Databases: "#f5a623", Blockchain: "#4b3fd6" };

export default async function Home() {
  const [{ items }, faqR, testiR] = await Promise.all([getCatalogue(), listFaqs(), listTestimonials()]);
  const d = toDiscovery(items);
  const featured = FEATURED.map((s) => d.find((p) => p.slug === s)).filter((p): p is NonNullable<typeof p> => !!p);
  const faqs = faqR.ok ? faqR.data : [];
  const testimonials = testiR.ok ? testiR.data : [];
  const preview = d.find((p) => p.slug === "smart-irrigation-system-esp32") ?? d[0];
  const tracks = Object.values(TRACKS).filter((t) => d.some((p) => p.track === t.key));
  const techCount = (slug: string) => d.filter((p) => p.techSlugs.includes(slug)).length;
  const sampleTopics = topicIndex.filter((_, i) => i % 23 === 0).slice(0, 26);

  return (
    <>
      <Hero preview={{ slug: preview.slug, title: preview.title, category: preview.category, technologies: preview.technologies, features: preview.features, color: TRACKS[preview.track].color }} />

      {/* DISCOVERY BAND — overlaps the hero */}
      <section id="discover" aria-labelledby="discover-h" className="container-x relative z-20 -mt-14 scroll-mt-28">
        <div className="glass-light p-5 sm:p-7" data-spotlight>
          <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <h2 id="discover-h" className="font-display text-xl font-bold sm:text-2xl">Jump straight to what fits you</h2>
              <p className="mt-1 text-sm text-ink-2">{items.length} projects · {tracks.length} tracks · software and hardware</p>
            </div>
            <Link href="/finder" className="btn btn-primary">Not sure? Take the 1-minute Finder</Link>
          </div>
          <div className="relative z-10 mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="t-meta mb-2 text-muted">By track</p>
              <ul className="flex flex-wrap gap-2">
                {tracks.map((t) => (
                  <li key={t.key}><Link href={`/projects?track=${t.key}`} className="chip !bg-white"><span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}<span className="t-meta text-muted">{d.filter((p) => p.track === t.key).length}</span></Link></li>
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

      {/* FEATURED BENTO */}
      <section aria-labelledby="featured-h" className="container-x section">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="t-kicker text-violet-ink">Featured projects</p>
            <h2 id="featured-h" className="t-h2 mt-3">Projects you can <span className="text-grad-brand">build, explain and present.</span></h2>
          </div>
          <Link href="/projects" className="btn btn-ghost">See all {items.length} projects <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
        <ul className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12">
          {featured.map((p, i) => (
            <li key={p.slug} className={i === 0 ? "md:col-span-2 lg:col-span-7 lg:row-span-2" : i === 1 ? "lg:col-span-5" : i === 2 ? "lg:col-span-5" : "lg:col-span-4"}>
              {i === 0 ? <ProjectCard p={p} variant="feature" priority /> : i < 3 ? <ProjectCard p={p} variant="split" /> : <ProjectCard p={p} />}
            </li>
          ))}
        </ul>
      </section>

      {/* TRACK TILES */}
      <section aria-labelledby="tracks-h" className="container-x pb-24">
        <div className="max-w-2xl">
          <p className="t-kicker text-violet-ink">Choose your playground</p>
          <h2 id="tracks-h" className="t-h2 mt-3">Six tracks. <span className="text-grad">Pick the one that excites you.</span></h2>
        </div>
        <ul className="mt-12 grid auto-rows-[15rem] gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tracks.map((t, i) => {
            const list = d.filter((p) => p.track === t.key);
            const ph = PHOTOS[TRACK_PHOTOS[t.key][0]];
            const big = i === 0 || i === 3;
            return (
              <li key={t.key} className={big ? "lg:col-span-2" : ""}>
                <Link href={`/projects?track=${t.key}`} className="group relative isolate flex h-full flex-col justify-between overflow-hidden rounded-[28px] p-6 text-white" data-spotlight data-tilt="5" style={{ background: t.grad }}>
                  <Image src={ph.src} alt="" fill sizes="(min-width:1024px) 50vw, 100vw" className="-z-10 object-cover opacity-30 mix-blend-luminosity transition-[opacity,transform] duration-700 group-hover:scale-110 group-hover:opacity-45" />
                  <div className="flex items-start justify-between">
                    <span className="glass grid h-12 w-12 place-items-center !rounded-2xl">{TRACK_ICON[t.key]}</span>
                    <span className="glass t-meta !rounded-full px-3 py-1">{list.length} projects</span>
                  </div>
                  <div>
                    <h3 className="font-display text-3xl font-bold tracking-tight">{t.label}</h3>
                    <p className="mt-1 line-clamp-1 text-sm text-white/90 transition-all duration-500 group-hover:line-clamp-none">{list.map((p) => p.title).join(" · ")}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <LabGallery items={GALLERY} />

      {/* TECHNOLOGY MESH */}
      <section aria-labelledby="tech-h" className="relative overflow-hidden section">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(40rem_28rem_at_15%_20%,rgba(123,63,228,.18),transparent_60%),radial-gradient(36rem_26rem_at_85%_30%,rgba(34,199,232,.18),transparent_60%),radial-gradient(30rem_22rem_at_50%_100%,rgba(255,106,99,.14),transparent_60%)]" />
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="t-kicker text-violet-ink">Technology explorer</p>
              <h2 id="tech-h" className="t-h2 mt-3">Learn the stack <span className="text-grad-brand">before you pick the project.</span></h2>
              <p className="t-lead mt-4">What it is, what to install, what examiners ask — and which projects use it.</p>
            </div>
            <Link href="/technologies" className="btn btn-ink">All {TECH.length} technologies</Link>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {GROUPS.map((g) => (
              <div key={g} className="glass-light p-5" data-spotlight>
                <p className="relative z-10 t-meta flex items-center gap-2 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: GROUP_GLOW[g], boxShadow: `0 0 14px ${GROUP_GLOW[g]}` }} aria-hidden />{g}</p>
                <ul className="relative z-10 mt-3 flex flex-wrap gap-2">
                  {TECH.filter((t) => t.group === g).map((t) => {
                    const n = techCount(t.slug);
                    return (
                      <li key={t.slug}>
                        <Link href={`/technologies/${t.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-3.5 font-semibold transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_var(--glow)]" style={{ ["--glow" as string]: GROUP_GLOW[g] }}>
                          {t.name}{n > 0 && <span className="t-meta rounded-md px-1.5 py-0.5 text-white" style={{ background: GROUP_GLOW[g] }}>{n}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-5 text-sm text-muted">Numbers show how many catalogue projects list each technology.</p>
        </div>
      </section>

      {/* FINDER TEASER */}
      <section aria-labelledby="finder-h" className="container-x">
        <div className="relative isolate overflow-hidden rounded-[36px] p-6 text-white sm:p-10 lg:p-14" style={{ background: "var(--grad-sunrise)" }}>
          <div aria-hidden className="aurora aurora-b right-[-10%] top-[-30%] h-[26rem] w-[26rem] bg-[#3b6cff]/60" />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div>
              <p className="t-kicker text-white/85">Project Finder</p>
              <h2 id="finder-h" className="t-h2 mt-3">Six questions. One minute. Projects that actually fit you.</h2>
              <p className="mt-4 max-w-md text-white/90">Tell us your course, branch and what you enjoy. Every match explains why it fits — no guesswork, no paid placement.</p>
            </div>
            <div className="glass p-5 sm:p-7" data-spotlight>
              <p className="relative z-10 t-meta text-white/80">Question 1 of 6</p>
              <p className="relative z-10 mt-1 font-display text-2xl font-bold">Which project are you working on?</p>
              <ul className="relative z-10 mt-5 grid gap-2.5 sm:grid-cols-2">
                {LEVELS.map((l) => (
                  <li key={l.v}><Link href={`/finder?level=${l.v}`} className="flex min-h-14 items-center rounded-2xl border border-white/30 bg-white/10 px-4 font-semibold transition-colors hover:bg-white hover:text-ink">{l.label}</Link></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <Journey steps={JOURNEY} />

      {/* LEARNING BENTO */}
      <section aria-labelledby="learn-h" className="container-x pb-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="t-kicker text-violet-ink">Learning Hub</p>
            <h2 id="learn-h" className="t-h2 mt-3">Guides for every stage — <span className="text-grad">free.</span></h2>
          </div>
          <Link href="/checklist" className="btn btn-ghost">Track progress with the checklist</Link>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((s, i) => (
            <div key={s.key} className={`relative overflow-hidden rounded-[28px] p-6 ${["bg-violet-soft", "bg-saffron-soft", "bg-cobalt-soft", "bg-coral-soft"][i]}`}>
              <p className="t-meta text-ink-2">Stage {i + 1}</p>
              <h3 className="t-h3 mt-1">{s.label}</h3>
              <ul className="mt-4 space-y-1">
                {GUIDES.filter((g) => g.stage === s.key).map((g) => (
                  <li key={g.slug}><Link href={`/learn/${g.slug}`} className="flex min-h-11 items-start justify-between gap-3 rounded-xl bg-white/70 px-3 py-2.5 transition-colors hover:bg-white"><span className="font-medium leading-snug">{g.title.replace(/^How to /, "").replace(/^./, (c) => c.toUpperCase())}</span><span className="t-meta shrink-0 pt-0.5 text-muted">{g.minutes}m</span></Link></li>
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
            <p className="t-kicker text-violet-ink">Idea Lab · {topicIndex.length} topic ideas</p>
            <h2 id="ideas-h" className="t-h2 mt-3">Start from a real-world problem.</h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/project-topics" className="btn btn-ink">Open the Idea Lab</Link>
            <WhatsAppCTA ctx={{ kind: "customise" }} label="Turn my idea into a project" variant="ghost" />
          </div>
        </div>
        <div className="mt-10 space-y-3" aria-label="Sample topic ideas">
          {[0, 1].map((row) => (
            <div key={row} className="marquee overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
              <ul className="marquee-track flex gap-3" style={{ animationDirection: row % 2 ? "reverse" : "normal", animationDuration: `${80 + row * 20}s` }}>
                {[...sampleTopics.slice(row * 13, row * 13 + 13), ...sampleTopics.slice(row * 13, row * 13 + 13)].map((t, i) => (
                  <li key={`${t.id}-${i}`} aria-hidden={i >= 13 ? true : undefined} className="glass-light shrink-0 !rounded-2xl px-4 py-3 text-[0.95rem] font-medium">{t.title.replace(/\.$/, "")}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="container-x pb-20" aria-labelledby="voices-heading">
          <h2 id="voices-heading" className="t-h2">From students who built with us.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {testimonials.slice(0, 3).map((t, i) => (
              <figure key={t.id ?? i} className="glass-light p-6"><blockquote className="leading-relaxed">“{t.quote}”</blockquote><figcaption className="mt-4 text-sm text-muted">{t.name}{t.role ? `, ${t.role}` : ""}</figcaption></figure>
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
