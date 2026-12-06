"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Phone, Sparkles } from "lucide-react";
import { useWhatsAppNumber, WaIcon } from "@/components/whatsapp/WhatsApp";
import { waMessage, waUrl, type WaContext } from "@/lib/whatsapp";
import { CONTACT } from "@/lib/site";

/**
 * Contact dock.
 * - md+: floating WhatsApp button (expands to a contextual label on hover/focus).
 * - <md: compact glass bottom bar — WhatsApp, Customize My Project, call. Content gets bottom padding via layout.
 * On a project page the message names the project.
 */
export default function WhatsAppButton({ phone }: { phone?: string }) {
  const pathname = usePathname();
  const number = useWhatsAppNumber();
  const slug = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  // A project page names its project in its own heading (the one public title); no list of titles is shipped.
  const [pageTitle, setPageTitle] = useState<string>();
  useEffect(() => { setPageTitle(slug ? document.getElementById("project-title")?.textContent?.trim() || undefined : undefined); }, [slug]);
  if (pathname.startsWith("/admin")) return null;
  const title = slug ? pageTitle : undefined;
  const ctx: WaContext = title ? { kind: "project", title } : pathname.startsWith("/custom-project") ? { kind: "customise" } : pathname.startsWith("/learn") || pathname.startsWith("/checklist") ? { kind: "support" } : { kind: "general" };
  const href = waUrl(waMessage(ctx), number);
  const label = title ? "Ask about this project" : "Chat on WhatsApp";
  const tel = (phone ?? CONTACT.phone).replace(/\s/g, "");

  return (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer"
        className="wa-pulse group fixed bottom-6 right-6 z-[45] hidden h-14 items-center gap-0 overflow-hidden rounded-full bg-wa pl-[17px] pr-[17px] text-white shadow-[0_16px_36px_-12px_rgba(14,122,65,.85)] ring-4 ring-white/60 transition-all duration-300 hover:gap-2.5 hover:bg-wa-hover hover:pr-5 focus-visible:gap-2.5 focus-visible:pr-5 md:flex">
        <WaIcon size={22} />
        <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-[max-width] duration-300 group-hover:max-w-52 group-focus-visible:max-w-52">{label}</span>
        <span className="sr-only">{title ? `${label}: ${title}` : label} (opens WhatsApp)</span>
      </a>

      <nav aria-label="Quick contact" className="fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-[45] md:hidden">
        <div className="glass-light flex items-center gap-1.5 !rounded-2xl p-1.5">
          <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-sm !min-h-12 flex-1">
            <WaIcon size={19} /> {title ? "Ask about this" : "WhatsApp us"}
            <span className="sr-only">{title ? ` about ${title}` : ""} (opens WhatsApp)</span>
          </a>
          <Link href="/custom-project" className="btn btn-sm btn-ghost !min-h-12 !px-3"><Sparkles size={17} aria-hidden /> Customize</Link>
          <a href={`tel:${tel}`} aria-label={`Call ${CONTACT.phone}`} className="grid h-12 w-12 place-items-center rounded-xl border border-line-strong bg-white/80 text-ink"><Phone size={18} aria-hidden /></a>
        </div>
      </nav>
    </>
  );
}
