"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, CornerDownLeft } from "lucide-react";
import type { SearchEntry } from "@/lib/search-index";

/** Accessible search dialog (combobox + listbox) with instant suggestions. Opens with "/" or Ctrl/⌘+K. */
export default function SiteSearch({ index }: { index: SearchEntry[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.closest("input, textarea, select, [contenteditable]"));
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); setOpen(true); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) { setQ(""); setActive(0); requestAnimationFrame(() => inputRef.current?.focus()); document.body.style.overflow = "hidden"; }
    else document.body.style.overflow = "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const results = useMemo(() => {
    const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length) return index.filter((e) => e.kind === "Page").slice(0, 6);
    return index
      .map((e) => ({ e, score: words.every((w) => e.terms.includes(w)) ? (e.label.toLowerCase().startsWith(words[0]) ? 3 : 1) + (e.kind === "Project" ? 0.5 : 0) : 0 }))
      .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 8).map((x) => x.e);
  }, [q, index]);

  const close = () => { setOpen(false); triggerRef.current?.focus(); };
  const go = (href: string) => { setOpen(false); router.push(href); };
  const submit = () => {
    if (results[active]) go(results[active].href);
    else if (q.trim()) go(`/projects?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Search projects, technologies and guides"
        className="flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-white/70 px-3 text-sm text-muted transition-colors hover:border-ink hover:text-ink 2xl:w-52">
        <Search size={17} aria-hidden /> <span className="hidden 2xl:inline">Search…</span>
        <kbd className="t-meta ml-auto hidden rounded border border-line px-1.5 text-[0.68rem] 2xl:inline">/</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center bg-ink/45 px-3 pt-[8vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div role="dialog" aria-modal="true" aria-label="Search" className="sheet w-full max-w-xl overflow-hidden" onKeyDown={(e) => {
            if (e.key === "Escape") close();
            if (e.key === "Tab") { e.preventDefault(); inputRef.current?.focus(); }
          }}>
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search size={18} className="shrink-0 text-muted" aria-hidden />
              <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                  if (e.key === "Enter") { e.preventDefault(); submit(); }
                }}
                role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list" aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
                aria-label="Search" placeholder="Try “ESP32”, “face recognition”, “viva”…" className="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted" />
              <button type="button" onClick={close} aria-label="Close search" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-paper"><X size={18} /></button>
            </div>
            <ul id={listId} role="listbox" aria-label="Suggestions" className="max-h-[55vh] overflow-y-auto p-2">
              {results.map((r, i) => (
                <li key={r.href} id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(r.href)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${i === active ? "bg-plum-soft" : ""}`}>
                  <span className="t-meta w-20 shrink-0 text-muted">{r.kind}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{r.label}</span>
                  {r.meta && <span className="t-meta hidden shrink-0 text-muted sm:inline">{r.meta}</span>}
                  {i === active && <CornerDownLeft size={14} className="shrink-0 text-plum" aria-hidden />}
                </li>
              ))}
              {q.trim() && (
                <li role="presentation" className="mt-1 border-t border-line pt-1">
                  <button type="button" onClick={() => go(`/project-topics?q=${encodeURIComponent(q.trim())}`)} className="w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-paper">
                    Search the Idea Lab’s 668 topic ideas for “<strong>{q.trim()}</strong>” →
                  </button>
                </li>
              )}
              {!results.length && !q.trim() && <li className="px-3 py-4 text-sm text-muted">Start typing to search.</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
