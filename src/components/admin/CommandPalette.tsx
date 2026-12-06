"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { ALL_DESTINATIONS as EVERY_DESTINATION, canSee, type AdminRole, type Destination } from "./destinations";

const RECENT_KEY = "tps-admin-recent";

/** Pages opened from the palette most recently (this browser only), shown first when the box is empty. */
function recent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]").filter((x: unknown) => typeof x === "string").slice(0, 5); } catch { return []; }
}

function score(d: Destination, q: string) {
  const hay = `${d.label} ${d.keywords ?? ""} ${d.section}`.toLowerCase();
  if (d.label.toLowerCase().startsWith(q)) return 3;
  if (d.label.toLowerCase().includes(q)) return 2;
  return q.split(/\s+/).every((w) => hay.includes(w)) ? 1 : 0;
}

/** Ctrl+K / ⌘K: jump to any admin page by typing part of its name. Native <dialog> traps focus; Escape closes. */
export default function CommandPalette({ role }: { role: AdminRole }) {
  const ALL_DESTINATIONS = useMemo(() => EVERY_DESTINATION.filter((d) => canSee(d, role)), [role]);
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { setQ(""); setIndex(0); setRecents(recent()); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) {
      const first = recents.map((h) => ALL_DESTINATIONS.find((d) => d.href === h)).filter((d): d is Destination => !!d);
      return [...first, ...ALL_DESTINATIONS.filter((d) => !recents.includes(d.href))];
    }
    return ALL_DESTINATIONS.map((d) => [d, score(d, term)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([d]) => d);
  }, [q, recents, ALL_DESTINATIONS]);

  function go(d: Destination) {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([d.href, ...recent().filter((h) => h !== d.href)].slice(0, 5))); } catch { /* storage full or blocked: recents are optional */ }
    setOpen(false);
    router.push(d.href);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-keyshortcuts="Control+K Meta+K"
        className="flex min-h-10 min-w-0 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm text-muted transition-colors hover:border-ink/30 hover:text-ink">
        <Search size={16} aria-hidden /><span className="hidden sm:inline">Go to…</span>
        <kbd className="ml-2 hidden rounded border border-line bg-paper px-1.5 font-mono text-[0.7rem] text-muted md:inline">Ctrl K</kbd>
      </button>
      <dialog ref={ref} onClose={() => setOpen(false)} onCancel={() => setOpen(false)} aria-label="Go to an admin page"
        className="mt-[12vh] w-[min(36rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-black/40 open:animate-[gate-in_.25s_cubic-bezier(.16,1,.3,1)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} aria-hidden className="text-muted" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setIndex(0); }} placeholder="Type a page, e.g. requests, images, password"
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={results[index] ? `pal-${index}` : undefined} aria-label="Search admin pages"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
              if (e.key === "Enter" && results[index]) { e.preventDefault(); go(results[index]); }
            }}
            className="min-h-14 w-full bg-transparent text-base outline-none" />
        </div>
        <ul id="palette-list" role="listbox" aria-label="Admin pages" className="max-h-[min(60vh,26rem)] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">No page matches “{q}”.</li>}
          {results.map((d, i) => {
            const Icon = d.icon;
            return (
              <li key={d.href} id={`pal-${i}`} role="option" aria-selected={i === index}
                onMouseEnter={() => setIndex(i)} onClick={() => go(d)}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm ${i === index ? "bg-ink text-white" : "text-ink-2"}`}>
                {Icon && <Icon size={16} aria-hidden className={i === index ? "text-white/80" : "text-muted"} />}
                <span className="min-w-0 flex-1 truncate">{d.label}</span>
                <span className={`text-xs ${i === index ? "text-white/60" : "text-muted"}`}>{!q && recents.includes(d.href) ? "Recent" : d.section}</span>
                {i === index && <CornerDownLeft size={14} aria-hidden />}
              </li>
            );
          })}
        </ul>
      </dialog>
    </>
  );
}
