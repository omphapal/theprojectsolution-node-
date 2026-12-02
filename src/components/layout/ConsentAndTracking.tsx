"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";

const KEY = "tps-consent"; // "all" | "essential"

function sessionId() {
  try {
    let id = sessionStorage.getItem("tps-sid");
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem("tps-sid", id); }
    return id;
  } catch { return "unknown"; }
}

/** Cookie banner + privacy-respecting page-view events (only after explicit analytics consent; no fingerprinting). */
export default function ConsentAndTracking() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<string | null | undefined>(undefined);

  useEffect(() => { try { setConsent(localStorage.getItem(KEY)); } catch { setConsent(null); } }, []);

  useEffect(() => {
    if (consent !== "all" || pathname.startsWith("/admin")) return;
    api.post(E.analyticsEvent, { type: "page_view", path: pathname, referrer: document.referrer || null, sessionId: sessionId(), viewport: window.innerWidth });
  }, [consent, pathname]);

  const choose = (v: "all" | "essential") => { try { localStorage.setItem(KEY, v); } catch {} setConsent(v); };

  if (consent !== null) return null;
  return (
    <div role="dialog" aria-label="Cookie preferences" className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-xl rounded-2xl border hairline bg-ivory p-5 shadow-2xl">
      <p className="text-sm leading-relaxed">We use essential cookies to run the site. With your permission we also record anonymous page-view analytics to improve it. See our <Link href="/cookie-policy" className="underline">Cookie Policy</Link>.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-dark !min-h-11" onClick={() => choose("all")}>Accept analytics</button>
        <button className="btn btn-ghost !min-h-11" onClick={() => choose("essential")}>Essential only</button>
      </div>
    </div>
  );
}
