"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ProjectArt from "@/components/ui/ProjectArt";
import { trackOf } from "@/lib/catalogue";

type DeckItem = { slug: string; title: string; category?: string; technologies: string[]; features: string[] };

/**
 * Hero visual: three real catalogue projects dealt as spec cards. Pointer movement tilts the
 * deck in CSS 3D (transform only, GPU-composited, no WebGL). Hover/focus fans a card forward.
 * Reduced-motion users get the static composition.
 */
export default function HeroDeck({ items }: { items: DeckItem[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<number | null>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / r.width;
        const y = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
      });
    };
    const reset = () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", reset);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", onMove); document.removeEventListener("pointerleave", reset); };
  }, []);

  const poses = [
    { x: "-30%", y: "8%", r: -9, z: 0 },
    { x: "0%", y: "-4%", r: 2, z: 40 },
    { x: "30%", y: "12%", r: 10, z: 20 },
  ];

  return (
    <div className="relative mx-auto aspect-[5/4] w-full max-w-[34rem] [perspective:1400px]" aria-label="Example projects from the catalogue" role="group">
      {/* drafting marks */}
      <svg className="absolute inset-0 h-full w-full text-plum/25" viewBox="0 0 500 400" aria-hidden>
        <circle cx="250" cy="200" r="182" fill="none" stroke="currentColor" strokeDasharray="3 7" />
        <circle cx="250" cy="200" r="120" fill="none" stroke="currentColor" strokeDasharray="1 9" />
        <path d="M30 200h40M430 200h40M250 10v30M250 360v30" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <div ref={stage} className="absolute inset-0 transition-transform duration-300 ease-out [transform-style:preserve-3d]"
        style={{ transform: "rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))" }}>
        {items.slice(0, 3).map((p, i) => {
          const t = trackOf(p.category);
          const pose = poses[i];
          const lifted = focus === i;
          return (
            <Link key={p.slug} href={`/projects/${p.slug}`}
              onMouseEnter={() => setFocus(i)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(i)} onBlur={() => setFocus(null)}
              className="sheet absolute left-1/2 top-1/2 block w-[58%] overflow-hidden transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(.22,1,.36,1)] [animation:deal_900ms_cubic-bezier(.22,1,.36,1)_both] hover:shadow-[0_40px_60px_-30px_rgba(36,29,43,.55)]"
              style={{
                transform: `translate(-50%,-50%) translate(${pose.x},${pose.y}) translateZ(${lifted ? 90 : pose.z}px) rotate(${lifted ? 0 : pose.r}deg) scale(${lifted ? 1.04 : 1})`,
                zIndex: lifted ? 10 : i === 1 ? 3 : 2,
                animationDelay: `${200 + i * 130}ms`,
              }}>
              <ProjectArt slug={p.slug} category={p.category} className="aspect-[16/9]" label="" />
              <div className="p-3.5">
                <p className="t-meta font-medium" style={{ color: t.text }}>{p.category}</p>
                <p className="mt-1 font-display text-[0.98rem] font-semibold leading-snug">{p.title}</p>
                <ul className="mt-2.5 flex flex-wrap gap-1">{p.technologies.slice(0, 3).map((x) => <li key={x} className="tag !min-h-5 !px-1.5 !text-[0.62rem]">{x}</li>)}</ul>
                {lifted && p.features[0] && <p className="mt-2 border-t border-line pt-2 text-xs text-ink-2">✓ {p.features[0]}</p>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
