"use client";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type Variants } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import DiscoveryArt from "@/components/art/DiscoveryArt";
import VivaArt from "@/components/art/VivaArt";

type Cta = { label: string; href: string };
type Props = {
  id: string;
  step: string;
  title: React.ReactNode;
  text: string;
  points: string[];
  primary: Cta;
  secondary?: Cta;
  art: "discovery" | "viva";
  flip?: boolean;
};

/**
 * Editorial feature section: a large original illustration beside a short, well-spaced story.
 * The two variants reveal differently (a sideways wipe for discovery, a rising wipe for viva) and drift with a
 * gentle parallax. Everything is static under prefers-reduced-motion.
 */
export default function Showcase({ id, step, title, text, points, primary, secondary, art, flip }: Props) {
  const reduce = useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: frame, offset: ["start end", "end start"] });
  const drift = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-22, 22]);

  const wipe: Variants = art === "discovery"
    ? { hidden: { clipPath: "inset(0% 100% 0% 0% round 28px)" }, show: { clipPath: "inset(0% 0% 0% 0% round 28px)", transition: { duration: 1.1, ease: [0.65, 0, 0.35, 1] } } }
    : { hidden: { clipPath: "inset(100% 0% 0% 0% round 28px)" }, show: { clipPath: "inset(0% 0% 0% 0% round 28px)", transition: { duration: 1.1, ease: [0.65, 0, 0.35, 1] } } };
  const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.15 } } };
  const item: Variants = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } } };
  const inView = reduce ? {} : { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "-15% 0px" } };

  return (
    <section aria-labelledby={id} className="container-x section">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
        <motion.figure ref={frame} {...inView} variants={reduce ? undefined : wipe}
          className={`showcase-frame relative min-w-0 overflow-hidden rounded-[28px] lg:col-span-7 ${flip ? "lg:order-2" : ""}`}>
          <motion.div style={{ y: drift }} className="aspect-[4/3] scale-[1.08]">
            {art === "discovery" ? <DiscoveryArt /> : <VivaArt />}
          </motion.div>
          <figcaption className="absolute bottom-3 left-3 rounded-full bg-black/35 px-3 py-1 text-[0.72rem] font-medium tracking-wide text-white/85 backdrop-blur-md">Illustration</figcaption>
        </motion.figure>

        <motion.div {...inView} variants={reduce ? undefined : list} className={`min-w-0 lg:col-span-5 ${flip ? "lg:order-1" : ""}`}>
          <motion.p variants={reduce ? undefined : item} className="t-kicker text-muted">{step}</motion.p>
          <motion.h2 variants={reduce ? undefined : item} id={id} className="t-h2 mt-3 [overflow-wrap:anywhere]">{title}</motion.h2>
          <motion.p variants={reduce ? undefined : item} className="t-lead mt-5 max-w-xl">{text}</motion.p>
          <ul className="mt-7 space-y-3">
            {points.map((p) => (
              <motion.li key={p} variants={reduce ? undefined : item} className="flex min-w-0 gap-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet/10 text-violet"><Check size={14} aria-hidden /></span>
                <span className="min-w-0 text-ink-2">{p}</span>
              </motion.li>
            ))}
          </ul>
          <motion.div variants={reduce ? undefined : item} className="mt-8 flex flex-wrap gap-3">
            <Link href={primary.href} className="btn btn-primary">{primary.label}<ArrowRight size={17} aria-hidden /></Link>
            {secondary && <Link href={secondary.href} className="btn btn-ghost">{secondary.label}</Link>}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
