"use client";
import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Lenis from "lenis";
import { MOTION_TOKENS } from "@/lib/motion-tokens";

export default function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }));

  // Lenis smooth scroll — skipped for reduced-motion users and never on /admin (dense data screens).
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.location.pathname.startsWith("/admin")) return;
    const lenis = new Lenis({ duration: MOTION_TOKENS.duration.smoothScroll, smoothWheel: true, anchors: true });
    let raf = requestAnimationFrame(function loop(t) { lenis.raf(t); raf = requestAnimationFrame(loop); });
    return () => { cancelAnimationFrame(raf); lenis.destroy(); };
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
