"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CONSENT_CHANGE_EVENT, CONSENT_OPEN_EVENT, readConsent, track, trackEngagement, trackPageView, writeConsent, type TrackEvent,
} from "@/lib/analytics";

/** Opens the cookie preferences panel from anywhere (footer link, cookie policy page). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

export function CookieSettingsButton({ className = "" }: { className?: string }) {
  return <button type="button" onClick={openCookieSettings} className={className}>Cookie settings</button>;
}

/**
 * Cookie preferences + first-party analytics wiring.
 * Analytics starts only after "Accept analytics"; "Essential only" (or withdrawing later) deletes the IDs.
 */
export default function ConsentAndTracking() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<string | null | undefined>(undefined);
  const [panel, setPanel] = useState(false);
  const firstButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setConsent(readConsent());
    const open = () => setPanel(true);
    const changed = () => setConsent(readConsent());
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    window.addEventListener(CONSENT_CHANGE_EVENT, changed);
    return () => { window.removeEventListener(CONSENT_OPEN_EVENT, open); window.removeEventListener(CONSENT_CHANGE_EVENT, changed); };
  }, []);

  // Page view on every route change, then engaged (visible) time for that page when the visitor leaves it.
  useEffect(() => {
    if (consent !== "all" || pathname.startsWith("/admin")) return;
    trackPageView(pathname);
    let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
    let banked = 0;
    const flush = () => {
      if (visibleSince) { banked += (Date.now() - visibleSince) / 1000; visibleSince = 0; }
      if (banked >= 1) { trackEngagement(pathname, banked); banked = 0; }
    };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); else visibleSince = Date.now(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => { flush(); document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener("pagehide", flush); };
  }, [consent, pathname]);

  // Conversion clicks: WhatsApp, phone and email links anywhere on the site, plus elements marked data-track.
  useEffect(() => {
    if (consent !== "all") return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("a[href], [data-track]");
      if (!el) return;
      const label = el.dataset.trackLabel;
      if (el.dataset.track) return track(el.dataset.track as TrackEvent, label);
      const href = el.getAttribute("href") ?? "";
      if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) track("whatsapp_click", label ?? "link");
      else if (href.startsWith("tel:")) track("call_click", label);
      else if (href.startsWith("mailto:")) track("email_click", label);
      else if (/^https?:\/\//.test(href) && !href.startsWith(location.origin)) { try { track("outbound_click", new URL(href).hostname); } catch {} }
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [consent]);

  useEffect(() => { if (panel) firstButton.current?.focus(); }, [panel]);
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && consent) setPanel(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel, consent]);

  const choose = (v: "all" | "essential") => { writeConsent(v); setConsent(v); setPanel(false); };
  const show = consent === null || panel;

  return (
    <AnimatePresence>
      {show && consent !== undefined && (
        <motion.div role="dialog" aria-modal="false" aria-labelledby="consent-title" aria-describedby="consent-text"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="consent fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-[34rem] sm:bottom-5">
          <p id="consent-title" className="t-kicker text-violet-deep">Your privacy</p>
          <p id="consent-text" className="mt-2 text-[0.95rem] leading-relaxed text-ink-2">
            Essential storage keeps your saved projects and preferences on this device. With your permission we also measure
            anonymous visits — pages viewed, time on page, device type and where visitors come from — to improve the site.
            No advertising, no third-party trackers, no IP addresses stored. <Link href="/cookie-policy" className="link">Cookie Policy</Link>
          </p>
          {consent && <p className="mt-2 text-sm text-muted">Current choice: <strong className="text-ink">{consent === "all" ? "analytics allowed" : "essential only"}</strong></p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button ref={firstButton} type="button" className="btn btn-primary btn-sm" onClick={() => choose("all")}>Accept analytics</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => choose("essential")}>Essential only</button>
            {consent && <button type="button" className="btn btn-quiet btn-sm ml-auto" onClick={() => setPanel(false)}>Close</button>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
