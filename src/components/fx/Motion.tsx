"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { MOTION_TOKENS } from "@/lib/motion-tokens";

const EASE = MOTION_TOKENS.ease.standard;
const TAGS = { div: motion.div, li: motion.li, section: motion.section, nav: motion.nav } as const;

type RevealProps = {
  as?: keyof typeof TAGS;
  /** Seconds. Use small steps (0.06–0.1) for staggered siblings. */
  delay?: number;
  /** Starting offset in px; movement is dropped for visitors who prefer reduced motion (see Providers). */
  y?: number;
  className?: string;
  style?: CSSProperties;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children: ReactNode;
};

/**
 * Fades and lifts its content in the first time it scrolls into view. Transform and opacity only, so it never
 * shifts layout, and it runs on phones as well as desktops. `data-reveal` lets the no-script fallback show it.
 */
export function Reveal({ as = "div", delay = 0, y = 24, className, style, children, ...aria }: RevealProps) {
  const Tag = TAGS[as];
  return (
    <Tag data-reveal {...aria} className={className} style={style}
      initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12, margin: "0px 0px -6% 0px" }}
      transition={{ duration: MOTION_TOKENS.duration.reveal, delay, ease: EASE }}>
      {children}
    </Tag>
  );
}

/**
 * Counts up from zero to `value` when it first becomes visible. The server renders the final number, so search
 * engines, no-script visitors and reduced-motion visitors always see the real figure. Digits are tabular and the
 * box reserves the final width, so the count never moves surrounding text.
 */
export function CountUp({ value, className, duration = 1.1 }: { value: number; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
  const reduce = useReducedMotion();
  useEffect(() => {
    const node = ref.current?.firstChild;
    if (!inView || reduce || value <= 0 || !(node instanceof Text)) return;
    // Update the existing text node (not textContent) so React keeps ownership of it.
    const controls = animate(0, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => { node.nodeValue = String(Math.round(v)); } });
    return () => { controls.stop(); node.nodeValue = String(value); };
  }, [inView, reduce, value, duration]);
  return <span ref={ref} className={`inline-block text-right tabular-nums ${className ?? ""}`} style={{ minWidth: `${String(value).length}ch` }}>{value}</span>;
}
