"use client";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight, Check, ChevronDown, Search } from "lucide-react";
import { Magnetic } from "@/components/fx/Interactions";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { PHOTOS } from "@/data/photos";
import { DEGREES } from "@/lib/site";

const HeroOrbs = dynamic(() => import("@/components/three/HeroOrbs"), { ssr: false });

type Preview = { slug: string; title: string; category?: string; technologies: string[]; features: string[]; color: string };

/** WebGL only on capable, motion-tolerant desktops, after the page is idle. */
function useOrbs() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const mq = (q: string) => window.matchMedia(q).matches;
    if (!mq("(min-width: 1024px)") || mq("(prefers-reduced-motion: reduce)") || (navigator.hardwareConcurrency ?? 8) < 4) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    try { const c = document.createElement("canvas"); if (!(c.getContext("webgl2") || c.getContext("webgl"))) return; } catch { return; }
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const id = ric ? ric(() => setOk(true), { timeout: 2500 }) : window.setTimeout(() => setOk(true), 1200);
    return () => { (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id); clearTimeout(id); };
  }, []);
  return ok;
}

const WORDS: { w: string; grad?: boolean }[][] = [[{ w: "Big" }, { w: "ideas" }], [{ w: "start" }, { w: "with" }, { w: "a" }], [{ w: "project.", grad: true }]];

export default function Hero({ preview }: { preview: Preview }) {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const orbs = useOrbs();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yText = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, reduce ? 1 : 0]);
  const yBack = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 60]);
  const yMid = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -60]);
  const yFront = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -160]);

  // Pointer parallax via CSS variables (no React re-render per move).
  useEffect(() => {
    const el = stageRef.current;
    if (!el || reduce || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--px", ((e.clientX / window.innerWidth) - 0.5).toFixed(3));
        el.style.setProperty("--py", ((e.clientY / window.innerHeight) - 0.5).toFixed(3));
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); };
  }, [reduce]);

  const layer = (depth: number) => ({ transform: `translate3d(calc(var(--px,0) * ${depth * -46}px), calc(var(--py,0) * ${depth * -34}px), 0)` });
  let i = 0;

  return (
    <section ref={ref} className="stage grain on-dark relative -mt-[var(--header-h)] overflow-hidden" aria-labelledby="hero-title">
      {/* Atmosphere */}
      <div aria-hidden className="aurora aurora-a left-[-12%] top-[-10%] h-[36rem] w-[36rem] bg-[#7b3fe4]/70" />
      <div aria-hidden className="aurora aurora-b right-[-10%] top-[20%] h-[30rem] w-[30rem] bg-[#3b6cff]/60" />
      <div aria-hidden className="aurora aurora-c bottom-[-20%] left-[30%] h-[28rem] w-[34rem] bg-[#f2508f]/45" />
      <div aria-hidden className="grid-floor absolute inset-x-[-20%] bottom-[-30%] h-[70%] [transform:perspective(700px)_rotateX(62deg)]" />

      <div ref={stageRef} className="container-x relative z-10 grid min-h-[100svh] items-center gap-12 pb-20 pt-[calc(var(--header-h)+2.5rem)] lg:grid-cols-[1.02fr_1fr] lg:gap-6 lg:pb-16">
        <motion.div style={{ y: yText, opacity: fade }}>
          <p className="glass enter inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 !rounded-full px-4 py-2 text-sm">
            <span className="h-2 w-2 rounded-full bg-[#4ade80] shadow-[0_0_12px_#4ade80]" aria-hidden />
            Final-year projects for <span className="font-semibold">{DEGREES.join(" · ")}</span>
          </p>
          <h1 id="hero-title" className="t-display mt-7">
            {WORDS.map((line, li) => (
              <span key={li} className="block">
                {line.map((w) => {
                  const d = 150 + (i++) * 90;
                  return <span key={w.w} className={`word mr-[0.22em] ${w.grad ? "text-grad animate" : ""}`} style={{ animationDelay: `${d}ms` }}>{w.w}</span>;
                })}
              </span>
            ))}
          </h1>
          <p className="t-lead enter enter-3 mt-7 !text-white/80">
            Discover final-year projects, explore emerging technologies and turn your academic ideas into practical innovations.
          </p>

          <div className="enter enter-4 mt-8 flex flex-wrap items-center gap-3">
            <Magnetic><Link href="/projects" className="btn btn-primary btn-lg">Explore projects <ArrowRight size={19} aria-hidden /></Link></Magnetic>
            <Link href="/finder" className="btn btn-glass btn-lg">Find my project</Link>
            <WhatsAppCTA ctx={{ kind: "general" }} label="WhatsApp us" variant="glass" size="lg" />
          </div>

          <form action="/projects" role="search" className="glass enter enter-4 mt-8 flex max-w-xl items-center gap-2 !rounded-2xl p-1.5">
            <Search size={19} className="ml-3 shrink-0 text-white/70" aria-hidden />
            <label htmlFor="hero-q" className="sr-only">Search projects</label>
            <input id="hero-q" name="q" type="search" placeholder="Search ESP32, face recognition, Android…" className="relative z-10 h-12 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/55" />
            <button className="btn relative z-10 shrink-0 bg-white text-ink hover:bg-white/90">Search</button>
          </form>
        </motion.div>

        {/* Constellation: real photos + a live catalogue preview in glass, layered by depth */}
        <div className="relative mx-auto aspect-[1/1.02] w-full max-w-[36rem] [perspective:1200px]">
          {orbs && <div className="pointer-events-none absolute inset-[-12%_-18%_-12%_-6%] opacity-80"><HeroOrbs /></div>}

          <motion.div style={{ y: yBack }} className="absolute inset-x-[6%] top-[10%] h-[52%]">
            <div style={layer(0.3)} className="h-full transition-transform duration-500 ease-out">
              <figure className="glass enter enter-2 h-full !rounded-[28px] p-2 [transform:rotate(-4deg)]">
                <div className="relative h-full overflow-hidden rounded-[22px]">
                  <Image src={PHOTOS["college-lab-2"].src} alt={PHOTOS["college-lab-2"].alt} fill preload loading="eager" sizes="(min-width:1024px) 34vw, 90vw" className="object-cover" />
                  <div aria-hidden className="absolute inset-0 bg-[linear-gradient(160deg,rgba(123,63,228,.25),transparent_50%,rgba(11,8,32,.5))]" />
                </div>
              </figure>
            </div>
          </motion.div>

          <motion.div style={{ y: yMid }} className="absolute left-[-2%] top-[52%] w-[42%]">
            <div style={layer(0.7)} className="transition-transform duration-500 ease-out">
              <figure className="glass enter enter-3 !rounded-[22px] p-1.5 [transform:rotate(-7deg)]">
                <div className="relative aspect-[4/3] overflow-hidden rounded-[17px]"><Image src={PHOTOS["arduino-dht11"].src} alt={PHOTOS["arduino-dht11"].alt} fill sizes="240px" className="object-cover" /></div>
                <figcaption className="t-meta px-2 pb-1 pt-2 text-white/80">Sensor + Arduino</figcaption>
              </figure>
            </div>
          </motion.div>

          <motion.div style={{ y: yMid }} className="absolute right-[-3%] top-[2%] w-[30%]">
            <div style={layer(0.9)} className="transition-transform duration-500 ease-out">
              <figure className="glass enter enter-3 !rounded-[22px] p-1.5 [transform:rotate(6deg)]">
                <div className="relative aspect-[3/4] overflow-hidden rounded-[17px]"><Image src={PHOTOS["phone-hand-2"].src} alt={PHOTOS["phone-hand-2"].alt} fill sizes="180px" className="object-cover object-[60%_50%]" /></div>
              </figure>
            </div>
          </motion.div>

          {/* Live catalogue preview */}
          <motion.div style={{ y: yFront }} className="absolute bottom-[2%] right-[0%] w-[66%]">
            <div style={layer(1.2)} className="transition-transform duration-500 ease-out">
              <div className="glass enter enter-4 p-4 sm:p-5" data-spotlight>
                <p className="t-meta flex items-center gap-2 text-white/75"><span className="h-2 w-2 rounded-full" style={{ background: preview.color }} aria-hidden />{preview.category} · from the catalogue</p>
                <Link href={`/projects/${preview.slug}`} className="relative z-10 mt-1.5 block font-display text-lg font-bold leading-snug hover:underline sm:text-xl">{preview.title}</Link>
                <ul className="mt-3 space-y-1 text-sm text-white/85">
                  {preview.features.slice(0, 3).map((f) => <li key={f} className="flex items-center gap-2"><Check size={14} className="text-[#4ade80]" aria-hidden />{f}</li>)}
                </ul>
                <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2">
                  <ul className="flex flex-wrap gap-1">{preview.technologies.slice(0, 3).map((x) => <li key={x} className="tag tag-glass !text-[0.66rem]">{x}</li>)}</ul>
                  <WhatsAppCTA ctx={{ kind: "project", title: preview.title }} variant="icon" />
                </div>
              </div>
            </div>
          </motion.div>

          {/* Floating technology badges */}
          {[
            { t: "ESP32", c: "#22c7e8", pos: "left-[2%] top-[4%]", d: 1.4 },
            { t: "TensorFlow", c: "#f5c04e", pos: "right-[30%] top-[-4%]", d: 1.1 },
            { t: "Android", c: "#ff6a63", pos: "left-[-8%] top-[42%]", d: 1.6 },
            { t: "React", c: "#5c8bff", pos: "right-[-4%] top-[44%]", d: 0.8 },
          ].map((b, k) => (
            <div key={b.t} aria-hidden className={`absolute ${b.pos} hidden sm:block`} style={layer(b.d)}>
              <span className="glass enter inline-flex items-center gap-2 !rounded-full px-3 py-1.5 font-mono text-xs" style={{ animationDelay: `${700 + k * 120}ms`, boxShadow: `0 0 28px -6px ${b.c}` }}>
                <span className="h-2 w-2 rounded-full" style={{ background: b.c }} />{b.t}
              </span>
            </div>
          ))}
        </div>
      </div>

      <a href="#discover" className="absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 flex-col items-center gap-1 text-xs text-white/60 hover:text-white lg:flex">
        Scroll to explore <ChevronDown size={18} className="animate-bounce" aria-hidden />
      </a>
    </section>
  );
}
