"use client";
import Image from "next/image";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

/** Background photo that drifts slower than the page (scroll parallax). Static under reduced motion. */
export default function ParallaxPhoto({ src, alt, priority, className = "", strength = 90 }: { src: string; alt: string; priority?: boolean; className?: string; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : strength]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.08, reduce ? 1.08 : 1.18]);
  return (
    <div ref={ref} className={`absolute inset-0 overflow-hidden ${className}`}>
      <motion.div style={{ y, scale }} className="absolute inset-0">
        {/^https?:\/\//.test(src)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={src} alt={alt} className="h-full w-full object-cover" />
          : <Image src={src} alt={alt} fill preload={priority} loading={priority ? "eager" : "lazy"} sizes="100vw" className="object-cover" />}
      </motion.div>
    </div>
  );
}
