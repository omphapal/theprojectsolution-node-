"use client";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import { Magnetic } from "@/components/fx/Interactions";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { PHOTOS } from "@/data/photos";
import { DEGREES } from "@/lib/site";

const CircuitBoard = dynamic(() => import("@/components/three/CircuitBoard"), { ssr: false });

type Preview = { slug: string; title: string; category?: string; technologies: string[]; points: string[]; color: string };

/** WebGL only on capable, motion-tolerant desktops, after the page is idle. */
function useWebGL() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const mq = (q: string) => window.matchMedia(q).matches;
    if (!mq("(min-width: 1024px)") || mq("(prefers-reduced-motion: reduce)") || (navigator.hardwareConcurrency ?? 8) < 4) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    try { const c = document.createElement("canvas"); if (!(c.getContext("webgl2") || c.getContext("webgl"))) return; } catch { return; }
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const id = ric ? ric(() => setOk(true), { timeout: 2000 }) : window.setTimeout(() => setOk(true), 900);
    return () => { (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id); clearTimeout(id); };
  }, []);
  return ok;
}

const LINES: { w: string; em?: boolean }[][] = [
  [{ w: "Build" }, { w: "a" }, { w: "final-year" }],
  [{ w: "project" }, { w: "you" }, { w: "can" }],
  [{ w: "actually", em: true }, { w: "explain.", em: true }],
];

/** Text the admin set in Website content → Homepage banner. Anything left empty keeps the built-in wording. */
export type HeroCopy = { eyebrow?: string; title?: string; lead?: string; primary?: { label: string; url: string }; secondary?: { label: string; url: string } };

export default function Hero({ preview, stats, copy }: { preview?: Preview; stats: { projects: number; tracks: number; topics: number; guides: number; iot: number }; copy?: HeroCopy }) {
  const lines = copy?.title ? [copy.title.split(/\s+/).filter(Boolean).map((w, k) => ({ w, k }))] : null;
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const capable = useWebGL();
  const [tooSlow, setTooSlow] = useState(false);
  const webgl = capable && !tooSlow;
  const progress = useRef(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => { progress.current = v; });
  const yText = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 110]);
  const fade = useTransform(scrollYProgress, [0, 0.75], [1, reduce ? 1 : 0]);
  const yCard = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -120]);
  let i = 0;

  return (
    <section ref={ref} className="stage grain on-dark relative -mt-[var(--header-h)] overflow-hidden" aria-labelledby="hero-title">
      <div aria-hidden className="grid-floor absolute inset-x-[-10%] bottom-[-35%] h-[75%] [transform:perspective(800px)_rotateX(64deg)]" />

      {/* 3D board (desktop) or graded photograph (mobile / reduced motion / no WebGL) */}
      <div aria-hidden className="absolute inset-y-0 right-[-8%] hidden w-[64%] lg:block [mask-image:linear-gradient(90deg,transparent,#000_28%),linear-gradient(180deg,#000_70%,transparent)] [mask-composite:intersect] [-webkit-mask-composite:source-in]">
        {webgl ? <CircuitBoard progress={progress} onUnsupported={() => setTooSlow(true)} /> : (
          <div className="absolute inset-[14%_10%_14%_4%] opacity-40 mix-blend-screen [mask-image:radial-gradient(closest-side,#000_55%,transparent)]">
            <Image src={PHOTOS["esp32-devboard"].src} alt="" fill sizes="50vw" className="object-contain [filter:invert(1)_grayscale(1)_contrast(1.2)]" />
          </div>
        )}
      </div>

      <div className="container-x relative z-10 grid min-h-[min(100svh,64rem)] grid-cols-[minmax(0,1fr)] content-center gap-12 pb-28 pt-[calc(var(--header-h)+3.5rem)] lg:grid-cols-[1.08fr_0.92fr]">
        <motion.div style={{ y: yText, opacity: fade }} className="min-w-0">
          <p className="t-kicker enter text-white/70">{copy?.eyebrow ?? `Final-year projects · ${DEGREES.join(" · ")}`}</p>
          <h1 id="hero-title" className="t-display mt-7">
            {lines ? lines.map((line, li) => (
              <span key={li} className="line-mask">
                {line.map((w) => {
                  const d = 120 + (i++) * 70;
                  return <span key={w.k} className="word mr-[0.2em]" style={{ animationDelay: `${d}ms` }}>{w.w}</span>;
                })}
              </span>
            )) : LINES.map((line, li) => (
              <span key={li} className="line-mask">
                {line.map((w) => {
                  const d = 120 + (i++) * 70;
                  return <span key={w.w} className={`word mr-[0.2em] ${w.em ? "em" : ""}`} style={{ animationDelay: `${d}ms` }}>{w.w}</span>;
                })}
              </span>
            ))}
          </h1>
          <p className="t-lead enter enter-3 mt-7 max-w-[34rem]">
            {copy?.lead ?? <>Explore {stats.iot} IoT &amp; embedded builds and {stats.projects + stats.topics - stats.iot} more projects across {stats.tracks} domains, learn the technology behind them and prepare for your viva — with a mentor one WhatsApp message away.</>}
          </p>

          <div className="enter enter-4 mt-9 flex flex-wrap items-center gap-3">
            <Magnetic><Link href={copy?.primary?.url ?? "/projects"} className="btn btn-primary btn-lg">{copy?.primary?.label ?? "Explore projects"} <ArrowRight size={18} aria-hidden /></Link></Magnetic>
            <Link href={copy?.secondary?.url ?? "/custom-project"} className="btn btn-ghost btn-lg">{copy?.secondary?.label ?? "Customize My Project"}</Link>
            <WhatsAppCTA ctx={{ kind: "general" }} label="WhatsApp us" variant="link" className="!text-white/85 hover:!text-white ml-2" />
          </div>

          <form action="/projects" role="search" className="glass enter enter-4 mt-10 flex max-w-[34rem] items-center gap-2 !rounded-full p-1.5">
            <Search size={18} className="ml-4 shrink-0 text-white/60" aria-hidden />
            <label htmlFor="hero-q" className="sr-only">Search projects</label>
            <input id="hero-q" name="q" type="search" placeholder="Try ESP32, face recognition, Android…" className="relative z-10 h-11 min-w-0 flex-1 bg-transparent text-[0.98rem] text-white outline-none placeholder:text-white/45" />
            <button className="btn btn-light btn-sm relative z-10 shrink-0">Search</button>
          </form>
        </motion.div>

        {/* One real catalogue record (its public teaser, as on its own page) floating in glass over the board */}
        {preview && <motion.div style={{ y: yCard }} className="relative hidden self-end lg:block">
          <div className="glass enter enter-4 ml-auto w-[min(23rem,100%)] p-5" data-spotlight>
            <p className="t-meta relative z-10 flex items-center gap-2 text-white/60"><span className="live-dot h-1.5 w-1.5 rounded-full bg-ember-light" aria-hidden />From the catalogue · {preview.category}</p>
            <Link href={`/projects/${preview.slug}`} className="relative z-10 mt-2 block text-lg font-semibold leading-snug tracking-tight hover:underline">{preview.title}</Link>
            <ul className="relative z-10 mt-3 space-y-1.5 text-sm text-white/72">
              {preview.points.slice(0, 3).map((f) => <li key={f} className="flex gap-2.5"><span className="mt-2 h-px w-3 shrink-0 bg-white/40" aria-hidden />{f}</li>)}
            </ul>
            <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-4">
              <ul className="flex flex-wrap gap-1">{preview.technologies.slice(0, 3).map((x) => <li key={x} className="tag tag-glass">{x}</li>)}</ul>
              <Link href={`/projects/${preview.slug}`} aria-label={`View ${preview.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-ink transition-transform hover:rotate-45"><ArrowUpRight size={16} aria-hidden /></Link>
            </div>
          </div>
        </motion.div>}
      </div>

      {/* Facts strip: real counts, no invented metrics */}
      <div className="relative z-10 border-t border-white/10">
        <dl className="container-x grid grid-cols-2 py-5 sm:grid-cols-4">
          {[
            [stats.iot, "IoT & embedded"],
            [stats.projects, "detailed projects"],
            [stats.topics, "project ideas"],
            [stats.guides, "free guides"],
          ].map(([n, l], k) => (
            <div key={l} className={`flex items-baseline gap-2.5 py-1 ${k ? "sm:border-l sm:border-white/10 sm:pl-6" : ""}`}>
              <dt className="order-2 text-sm text-white/55">{l}</dt>
              <dd className="t-num order-1 text-3xl text-white">{n}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
