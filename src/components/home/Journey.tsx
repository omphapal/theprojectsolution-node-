"use client";
import Image from "next/image";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { PHOTOS } from "@/data/photos";
import DiscoveryArt from "@/components/art/DiscoveryArt";
import VivaArt from "@/components/art/VivaArt";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";

export type JourneyStep = { title: string; text: string } & ({ photo: string; art?: never } | { art: "discovery" | "viva"; photo?: never });

/** Sticky storytelling: heading pins on the left while steps scroll; a hairline fills with progress. */
export default function Journey({ steps }: { steps: JourneyStep[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 70%", "end 60%"] });
  const fill = useTransform(scrollYProgress, [0, 1], [0, 1]);
  return (
    <section aria-labelledby="journey-h" className="container-x section">
      <div ref={ref} className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+3rem)] lg:self-start">
          <p className="t-kicker text-muted">How it works</p>
          <h2 id="journey-h" className="t-h2 mt-3">From a topic to a <span className="text-grad-brand">confident viva.</span></h2>
          <p className="t-lead mt-5">The same path every student walks — with support at each step. Exact deliverables are confirmed for your project when you enquire.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <WhatsAppCTA ctx={{ kind: "support" }} label="Ask about project support" />
          </div>
        </div>
        <div className="relative pl-10 sm:pl-14">
          <div aria-hidden className="absolute bottom-6 left-[15.5px] top-6 w-px bg-line-strong sm:left-[23.5px]">
            <motion.div style={{ scaleY: fill }} className="h-full w-full origin-top bg-violet" />
          </div>
          <ol className="space-y-6">
          {steps.map((s, i) => (
            <motion.li key={s.title} initial={{ y: 48, scale: 0.97 }} whileInView={{ y: 0, scale: 1 }} viewport={{ once: true, margin: "-15% 0px" }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="relative">
              <span className="t-num absolute -left-10 top-5 grid h-8 w-8 place-items-center rounded-full border border-line-strong bg-paper text-lg text-violet sm:-left-14 sm:h-12 sm:w-12 sm:text-2xl">{i + 1}</span>
              <div className="sheet grid overflow-hidden sm:grid-cols-[1fr_11rem]">
                <div className="p-6">
                  <h3 className="t-h3">{s.title}</h3>
                  <p className="mt-2 text-ink-2">{s.text}</p>
                </div>
                <div className="photo-frame !rounded-none relative hidden sm:block" aria-hidden>
                  {s.art === "discovery" ? <DiscoveryArt still className="absolute inset-0" /> : s.art === "viva" ? <VivaArt still className="absolute inset-0" /> : s.photo ? <Image src={PHOTOS[s.photo].src} alt="" fill sizes="176px" className="object-cover" /> : null}
                </div>
              </div>
            </motion.li>
          ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
