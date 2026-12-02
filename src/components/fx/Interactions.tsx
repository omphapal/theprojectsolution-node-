"use client";
import { useEffect, useRef } from "react";

const canAnimate = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(pointer: fine)").matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One delegated pointer listener drives every `[data-spotlight]` surface (sets --mx/--my/--spot)
 * and every `[data-tilt]` card (sets a small 3D rotation). Mounted once in the public layout.
 */
export function Spotlight() {
  useEffect(() => {
    if (!canAnimate()) return;
    let active: HTMLElement | null = null;
    let tilt: HTMLElement | null = null;
    let raf = 0;
    const reset = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.setProperty("--spot", "0");
      if (el.hasAttribute("data-tilt")) el.style.transform = "";
    };
    const onMove = (e: PointerEvent) => {
      const target = e.target as Element | null;
      const el = target?.closest<HTMLElement>("[data-spotlight]") ?? null;
      const t = target?.closest<HTMLElement>("[data-tilt]") ?? null;
      if (el !== active) { reset(active); active = el; }
      if (t !== tilt) { reset(tilt); tilt = t; }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (active) {
          const r = active.getBoundingClientRect();
          active.style.setProperty("--mx", `${e.clientX - r.left}px`);
          active.style.setProperty("--my", `${e.clientY - r.top}px`);
          active.style.setProperty("--spot", "1");
        }
        if (tilt) {
          const r = tilt.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          const y = (e.clientY - r.top) / r.height - 0.5;
          const max = Number(tilt.dataset.tilt || 6);
          tilt.style.transform = `perspective(900px) rotateX(${(-y * max).toFixed(2)}deg) rotateY(${(x * max).toFixed(2)}deg)`;
        }
      });
    };
    const onLeave = () => { reset(active); reset(tilt); active = tilt = null; };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);
  return null;
}

/** Wraps a CTA so it drifts slightly toward the cursor (desktop pointers only). */
export function Magnetic({ children, strength = 0.25, className = "" }: { children: React.ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canAnimate()) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * strength;
      const y = (e.clientY - (r.top + r.height / 2)) * strength;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    };
    const leave = () => { el.style.transform = ""; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [strength]);
  return <span ref={ref} className={`inline-flex transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] ${className}`}>{children}</span>;
}
