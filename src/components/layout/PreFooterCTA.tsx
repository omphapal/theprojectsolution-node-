"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Compass } from "lucide-react";
import { MOTION_TOKENS } from "@/lib/motion-tokens";

/** The last thing above the footer on every public page: two real next steps. */
export default function PreFooterCTA() {
  return (
    <section aria-labelledby="prefooter-h" className="container-x relative z-10 mt-24 -mb-32 md:-mb-36">
      <motion.div data-reveal
        initial={{ opacity: 0, y: 40, scale: 0.97 }} whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.8, ease: MOTION_TOKENS.ease.standard }}
        className="cta-panel on-dark relative isolate overflow-hidden rounded-[28px] px-5 py-12 text-center text-white sm:px-12 md:py-16">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <span className="orb orb-a left-[-18%] top-[-60%] h-[26rem] w-[26rem] bg-[radial-gradient(closest-side,rgba(241,180,135,.35),transparent)]" />
          <span className="orb orb-b bottom-[-70%] right-[-12%] h-[30rem] w-[30rem] bg-[radial-gradient(closest-side,rgba(196,166,221,.4),transparent)]" />
          <div className="grid-floor absolute inset-0 opacity-60" />
        </div>
        <motion.p className="t-kicker justify-center text-white/70"
          initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.15, ease: MOTION_TOKENS.ease.standard }}>
          Your next step
        </motion.p>
        <motion.h2 id="prefooter-h" className="t-h1 mx-auto mt-4 max-w-3xl"
          initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.22, ease: MOTION_TOKENS.ease.standard }}>
          Ready to build your <span className="em">next project?</span>
        </motion.h2>
        <motion.p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-white/80"
          initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.3, ease: MOTION_TOKENS.ease.standard }}>
          Choose a technology, explore project ideas, and start building something meaningful.
        </motion.p>
        <motion.div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center"
          initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.38, ease: MOTION_TOKENS.ease.standard }}>
          <Link href="/projects" className="btn btn-lg tap group bg-white text-ink shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)] hover:bg-white/90">
            Explore Projects <ArrowRight size={18} aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
          <Link href="/technologies" className="btn btn-glass btn-lg tap group">
            <Compass size={18} aria-hidden className="transition-transform duration-500 group-hover:rotate-45" /> Explore Technologies
          </Link>
        </motion.div>
      </motion.div>
    </section>
  );
}
