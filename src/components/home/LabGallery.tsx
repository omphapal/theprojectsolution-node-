"use client";
import Link from "next/link";
import Image from "next/image";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { PHOTOS } from "@/data/photos";

export type GalleryItem = { photo: string; title: string; text: string; href: string; cta: string; accent: string };

/**
 * "Inside a student lab": desktop pins the section and scrolls the strip horizontally
 * as you scroll down; touch screens and reduced-motion get a native swipeable row.
 */
export default function LabGallery({ items }: { items: GalleryItem[] }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0, 1], ["2%", "-62%"]);
  const progress = useTransform(scrollYProgress, [0, 1], [0, 1]);

  const Card = ({ it, i }: { it: GalleryItem; i: number }) => {
    const ph = PHOTOS[it.photo];
    return (
      <article className={`group relative isolate h-full shrink-0 overflow-hidden rounded-[28px] ${i % 3 === 0 ? "w-[78vw] sm:w-[34rem]" : "w-[70vw] sm:w-[26rem]"}`} data-spotlight>
        <Image src={ph.src} alt={ph.alt} fill sizes="(min-width:640px) 34rem, 80vw" className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-110" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_35%,rgba(11,8,32,.9))]" />
        <div aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: it.accent }} />
        <div className="glass absolute inset-x-3 bottom-3 p-5">
          <h3 className="font-display text-xl font-bold leading-tight">{it.title}</h3>
          <p className="mt-1.5 text-sm text-white/80">{it.text}</p>
          <Link href={it.href} className="relative z-10 mt-3 inline-flex items-center gap-1 text-sm font-semibold text-cyan hover:underline">{it.cta} <ArrowUpRight size={15} aria-hidden /></Link>
        </div>
      </article>
    );
  };

  return (
    <section ref={ref} aria-labelledby="lab-h" className="stage grain on-dark relative lg:h-[300vh]">
      <div className="lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center lg:overflow-hidden">
        <div className="container-x relative z-10 flex flex-wrap items-end justify-between gap-6 pt-20 lg:pt-[calc(var(--header-h)+1rem)]">
          <div className="max-w-2xl">
            <p className="t-kicker text-cyan">Inside a student lab</p>
            <h2 id="lab-h" className="t-h2 mt-3">Real boards. Real robots. <span className="text-grad">Real things you can build.</span></h2>
          </div>
          <p className="max-w-sm text-white/70">Photos of student-scale hardware and software work — the kind of build behind an IoT, robotics or AI project.</p>
        </div>
        {/* Desktop: scroll-driven strip */}
        <div className="relative z-10 mt-10 hidden h-[58vh] lg:block">
          <motion.div style={{ x: reduce ? 0 : x }} className="flex h-full gap-6 pl-[max(2.5rem,calc((100vw-1320px)/2+2.5rem))]">
            {items.map((it, i) => <Card key={it.title} it={it} i={i} />)}
          </motion.div>
          <div className="container-x mt-6"><div className="h-1 overflow-hidden rounded-full bg-white/10"><motion.div style={{ scaleX: progress }} className="h-full origin-left rounded-full bg-[linear-gradient(90deg,#ff6a63,#7b3fe4,#22c7e8)]" /></div></div>
        </div>
        {/* Touch / small screens: native horizontal scroll */}
        <div className="relative z-10 mt-8 flex h-[26rem] snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-16 [scrollbar-width:none] lg:hidden">
          {items.map((it, i) => <div key={it.title} className="snap-start"><Card it={it} i={i} /></div>)}
        </div>
      </div>
    </section>
  );
}
