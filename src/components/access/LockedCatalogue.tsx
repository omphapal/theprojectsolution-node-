"use client";
import { Lock, ShieldCheck, Sparkles } from "lucide-react";
import ProjectVisual from "@/components/projects/ProjectVisual";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import { useCatalogueAccess } from "@/components/access/CatalogueAccess";
import { trackOf, type Visual } from "@/lib/catalogue";

/**
 * A locked project list: the real count, real domain colours and illustrations, and blurred placeholder names.
 *
 * The placeholder names are generated filler, not project titles. The real names never reach this page until the
 * server has stored the visitor's details (see CatalogueAccess). Screen readers hear what is hidden and why.
 */
export type Preview = { kind: "detailed" | "topic"; domain: string; visual: Visual };

const WORDS = ["Smart", "Sensor", "Based", "Monitoring", "System", "Using", "Automated", "Wireless", "Detection", "Real-time", "Control", "Platform",
  "Secure", "Tracking", "Analysis", "Network", "Assistant", "Portal", "Management", "Prediction", "Alert", "Device", "Remote", "Model"];
/** Deterministic filler (same on server and client), 3–6 words long. */
function filler(i: number) {
  const n = 3 + ((i * 7) % 4);
  return Array.from({ length: n }, (_, k) => WORDS[(i * 5 + k * 11 + k * k) % WORDS.length]).join(" ");
}

export default function LockedCatalogue({ count, label, domain, previews, tone = "light", cols = 3, heading, compact }: {
  count: number; label: string; domain?: string; previews: Preview[]; tone?: "light" | "dark"; cols?: 2 | 3; heading?: string; compact?: boolean;
}) {
  const { openUnlock, status } = useCatalogueAccess();
  const dark = tone === "dark";
  const cards = previews.length ? previews : Array.from({ length: cols * 2 }, () => ({ kind: "detailed" as const, domain: domain ?? "iot", visual: { motif: "code", variant: "editor" } }));
  const grid = cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div data-gated className="locked-catalogue relative isolate" tabIndex={-1}>
      <p className="sr-only">{count} {label} are listed here. Their names and details are hidden until you fill in a short form; one form unlocks every domain.</p>
      <ul aria-hidden className={`grid min-h-[31rem] gap-4 ${grid} ${compact ? "max-h-[34rem] overflow-hidden" : ""}`}>
        {cards.map((p, i) => {
          const t = trackOf(p.domain);
          return (
            <li key={i} className={`locked-card min-w-0 overflow-hidden rounded-[20px] border ${i >= 3 ? "hidden sm:block" : ""} ${dark ? "border-white/12 bg-white/[.04]" : "border-line bg-card"}`} style={{ animationDelay: `${i * 90}ms` }}>
              <span className="relative block aspect-[16/9] overflow-hidden">
                <span className="absolute inset-0 scale-105 blur-[2px] saturate-[.85]"><ProjectVisual slug={`locked-${i}`} domain={p.domain} visual={p.visual} tone={dark ? "dark" : "light"} /></span>
                <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-night/55 text-white backdrop-blur"><Lock size={14} /></span>
              </span>
              <span className="block p-4">
                <span className={`t-meta flex items-center gap-1.5 ${dark ? "text-white/60" : "text-muted"}`}><span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.short} · {p.kind === "topic" ? "Project idea" : "Full project"}</span>
                <span className={`locked-title mt-2 block select-none font-semibold leading-snug ${dark ? "text-white" : "text-ink"}`}>{filler(i)}</span>
                <span className="mt-3 flex gap-1.5">{[0, 1, 2].map((k) => <span key={k} className={`h-5 rounded-full ${dark ? "bg-white/10" : "bg-line"}`} style={{ width: `${3 + ((i + k) % 3)}rem` }} />)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 h-3/5 ${dark ? "bg-[linear-gradient(180deg,transparent,rgba(16,12,22,.92))]" : "bg-[linear-gradient(180deg,transparent,var(--color-paper)_88%)]"}`} />
      {/* The call to action stays in view while the visitor scrolls past the placeholders. */}
      <div className="absolute inset-0 z-10 flex justify-center p-3 pt-10 sm:pt-16">
        <div className={`unlock-card sticky top-[calc(var(--header-h)+1.5rem)] h-fit w-full max-w-md rounded-[24px] p-6 text-center sm:p-8 ${dark ? "glass text-white" : "border border-line bg-card/95 shadow-[0_30px_70px_-30px_rgba(36,20,56,.45)] backdrop-blur"}`}>
          <span className="unlock-ring mx-auto grid h-14 w-14 place-items-center rounded-full bg-[linear-gradient(135deg,var(--color-violet),var(--color-ember))] text-white"><Lock size={22} aria-hidden /></span>
          <p className={`t-kicker mt-4 ${dark ? "text-white/60" : "text-muted"}`}>{heading ?? label}</p>
          <h3 data-gated-focus tabIndex={-1} className="t-h3 mt-2 !text-[1.5rem] outline-none">
            <span className="t-num">{count}</span> {count === 1 ? "project is" : "projects are"} waiting
          </h3>
          <p className={`mt-2 text-[0.95rem] ${dark ? "text-white/75" : "text-ink-2"}`}>Names, full details, technology stack and viva questions open after one short form. Free, about 30 seconds, and it unlocks every domain.</p>
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={() => openUnlock(domain)}>
            <Sparkles size={17} aria-hidden />Unlock {count} {count === 1 ? "project" : "projects"}
          </button>
          {status === "offline" && <p className={`mt-3 text-sm ${dark ? "text-white/75" : "text-ink-2"}`} role="status">Our server can&rsquo;t be reached right now, so the form can&rsquo;t be saved. Ask on WhatsApp and we&rsquo;ll send the list.</p>}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            <WhatsAppCTA ctx={{ kind: "general" }} label="Or ask on WhatsApp" variant={dark ? "glass" : "ghost"} size="sm" />
          </div>
          <p className={`mt-4 flex items-center justify-center gap-1.5 text-xs ${dark ? "text-white/55" : "text-muted"}`}><ShieldCheck size={14} aria-hidden />No spam. We never share your number.</p>
        </div>
      </div>
    </div>
  );
}
