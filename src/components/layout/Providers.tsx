"use client";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";

/**
 * React Query powers the admin console. Native scrolling is intentional: the previous
 * Lenis smooth-scroll hijack added JS work on every frame and hurt low-end Android phones.
 * MotionConfig "user": motion animations drop movement only for visitors who ask their OS for reduced motion;
 * phones and tablets get the same animations as desktops.
 */
export default function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }));
  return <MotionConfig reducedMotion="user"><QueryClientProvider client={client}>{children}</QueryClientProvider></MotionConfig>;
}
