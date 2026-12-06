"use client";
import { useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, GitCompareArrows } from "lucide-react";
import { useList } from "@/lib/local-lists";
import { track } from "@/lib/analytics";

/** Save + compare toggles. Both are real, persisted in this browser. */
export default function ProjectActions({ slug, title, compact, tone = "light" }: { slug: string; title: string; compact?: boolean; tone?: "light" | "glass" }) {
  const saved = useList("saved");
  const compare = useList("compare");
  const [msg, setMsg] = useState<string | null>(null);
  const isSaved = saved.has(slug);
  const inCompare = compare.has(slug);
  const size = compact ? "h-10 w-10" : "h-11 w-11";
  const idle = tone === "glass" ? "border-white/40 bg-white/20 text-white backdrop-blur-md hover:bg-white/35" : "border-line-strong bg-white text-ink hover:border-ink";
  return (
    <div className="relative z-10 flex items-center gap-1.5">
      <button type="button" aria-pressed={isSaved} onClick={() => { if (!isSaved) track("project_save", slug); setMsg(saved.toggle(slug)); }}
        aria-label={isSaved ? `Remove ${title} from saved projects` : `Save ${title}`} title={isSaved ? "Saved" : "Save"}
        className={`grid ${size} place-items-center rounded-xl border transition-colors ${isSaved ? "border-violet bg-violet text-white" : idle}`}>
        {isSaved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}
      </button>
      <button type="button" aria-pressed={inCompare} onClick={() => { if (!inCompare) track("project_compare", slug); setMsg(compare.toggle(slug)); }}
        aria-label={inCompare ? `Remove ${title} from comparison` : `Add ${title} to comparison`} title={inCompare ? "In comparison" : "Compare"}
        className={`grid ${size} place-items-center rounded-xl border transition-colors ${inCompare ? "border-ink bg-ink text-white" : idle}`}>
        <GitCompareArrows size={18} aria-hidden />
      </button>
      {msg && (
        <span role="status" className="absolute bottom-full right-0 mb-2 w-56 rounded-lg bg-ink px-3 py-2 text-xs text-white shadow-lg">
          {msg} {msg.startsWith("Compare") && <Link href="/compare" className="underline">Open comparison</Link>}
        </span>
      )}
    </div>
  );
}
