"use client";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Lock } from "lucide-react";
import { PHOTOS } from "@/data/photos";
import { TRACKS } from "@/lib/catalogue";

export type GalleryItem = { photo: string; title: string; text: string; track: string; learn?: { href: string; label: string } };

/**
 * "Inside a student lab": real hardware photos (public, licensed — see /credits) in an organised bento.
 * Each photo opens its domain's project list, which is locked until the visitor fills in the short form;
 * the badge shows that domain's real project count. A second link goes to the matching technology guide.
 */
export default function LabGallery({ items, counts }: { items: GalleryItem[]; counts: Record<string, number> }) {
  const reduce = useReducedMotion();
  // Bento spans for up to seven tiles on a 6-column grid (lg); simpler 2-column flow below.
  const spans = ["lg:col-span-3 lg:row-span-2", "lg:col-span-3", "lg:col-span-3", "lg:col-span-2", "lg:col-span-2", "lg:col-span-2", "lg:col-span-6"];

  return (
    <section aria-labelledby="lab-h" className="stage grain on-dark relative overflow-hidden py-20 lg:py-28">
      <div className="container-x relative z-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="t-kicker text-white/60">Inside a student lab</p>
            <h2 id="lab-h" className="t-h2 mt-3">Real boards. Real robots. <span className="text-grad">Real things you can build.</span></h2>
          </div>
          <p className="max-w-sm text-white/65">Student-scale hardware and software. Pick what you&rsquo;d like to build to see that domain&rsquo;s projects.</p>
        </div>

        <ul className="mt-10 grid auto-rows-[15rem] grid-cols-1 gap-4 sm:grid-cols-2 lg:auto-rows-[13.5rem] lg:grid-cols-6">
          {items.map((it, i) => {
            const ph = PHOTOS[it.photo];
            const t = TRACKS[it.track];
            const n = counts[it.track] ?? 0;
            return (
              <motion.li key={it.photo} className={`min-w-0 ${spans[i] ?? "lg:col-span-2"} ${i === items.length - 1 && items.length % 2 ? "sm:col-span-2" : ""}`}
                initial={reduce ? false : { opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.6, delay: (i % 3) * 0.08, ease: [0.22, 1, 0.36, 1] }}>
                <article className="lab-tile group relative isolate h-full overflow-hidden rounded-[22px] ring-1 ring-white/10" data-spotlight>
                  <Image src={ph.src} alt={ph.alt} fill sizes="(min-width:1024px) 50vw, (min-width:640px) 50vw, 100vw" className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.06]" />
                  <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(20,16,23,.15)_20%,rgba(20,16,23,.88))]" />
                  {t && (
                    <span className="glass t-meta absolute left-3 top-3 z-10 inline-flex items-center gap-2 !rounded-full px-3 py-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: t.color }} aria-hidden />{t.short}<span className="text-white/60">· {n}</span>
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 z-10 p-5">
                    <h3 className="text-lg font-semibold leading-tight tracking-tight">
                      {/* The whole tile opens the domain list. */}
                      <Link href={`/projects?track=${it.track}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">{it.title}</Link>
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm text-white/72">{it.text}</p>
                    <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium">
                      <span className="inline-flex items-center gap-1.5 text-ember-light"><Lock size={13} aria-hidden />{n} {t?.short ?? ""} projects<ArrowUpRight size={15} aria-hidden className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
                      {it.learn && <Link href={it.learn.href} className="relative z-20 text-white/70 underline-offset-4 hover:text-white hover:underline">{it.learn.label}</Link>}
                    </p>
                  </div>
                </article>
              </motion.li>
            );
          })}
        </ul>
        <p className="t-meta mt-5 text-white/45">Photos: real hardware from openly licensed sources, not deliverables. <Link href="/credits" className="underline">Credits</Link></p>
      </div>
    </section>
  );
}
