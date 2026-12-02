"use client";
import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { MOTION_TOKENS } from "@/lib/motion-tokens";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** Vertical timeline whose spine draws as you scroll (GSAP ScrollTrigger). Content is in the DOM for crawlers; reduced motion shows it fully drawn. */
export default function ProcessTimeline({ steps }: { steps: string[][] }) {
  const root = useRef<HTMLOListElement>(null);
  const spine = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !spine.current || !root.current) { if (spine.current) spine.current.style.transform = "scaleY(1)"; return; }
    gsap.fromTo(spine.current, { scaleY: 0 }, { scaleY: 1, ease: "none", transformOrigin: "top", scrollTrigger: { trigger: root.current, start: "top 70%", end: "bottom 60%", scrub: true } });
    gsap.utils.toArray<HTMLElement>(".step-dot").forEach((d) => {
      gsap.fromTo(d, { backgroundColor: "#e6e1d8", scale: 0.8 }, { backgroundColor: "#580070", scale: 1, duration: MOTION_TOKENS.duration.standard, scrollTrigger: { trigger: d, start: "top 65%", toggleActions: "play none none reverse" } });
    });
  }, { scope: root });

  return (
    <ol ref={root} className="relative mt-14 space-y-10 pl-10 md:pl-14">
      <div className="absolute bottom-2 left-[13px] top-2 w-px bg-ink/15 md:left-[17px]" aria-hidden />
      <div ref={spine} className="absolute bottom-2 left-[13px] top-2 w-px origin-top bg-cobalt md:left-[17px]" aria-hidden />
      {steps.map(([n, t, d]) => (
        <li key={n} className="relative grid gap-1 md:grid-cols-[10rem_1fr] md:gap-8">
          <span className="step-dot absolute -left-10 top-1 grid h-7 w-7 place-items-center rounded-full bg-stone font-mono text-[0.65rem] text-white md:-left-14 md:h-9 md:w-9" aria-hidden>{n}</span>
          <h3 className="text-xl md:text-2xl">{t}</h3>
          <p className="text-slate-soft">{d}</p>
        </li>
      ))}
    </ol>
  );
}
