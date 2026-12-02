"use client";
import { useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, GitCompareArrows } from "lucide-react";
import { useList } from "@/lib/local-lists";

/** Save + compare toggles. Both are real, persisted in this browser. */
export default function ProjectActions({ slug, title, compact }: { slug: string; title: string; compact?: boolean }) {
  const saved = useList("saved");
  const compare = useList("compare");
  const [msg, setMsg] = useState<string | null>(null);
  const isSaved = saved.has(slug);
  const inCompare = compare.has(slug);
  const size = compact ? "h-10 w-10" : "h-11 w-11";
  return (
    <div className="relative flex items-center gap-1.5">
      <button type="button" aria-pressed={isSaved} onClick={() => setMsg(saved.toggle(slug))}
        aria-label={isSaved ? `Remove ${title} from saved projects` : `Save ${title}`} title={isSaved ? "Saved" : "Save"}
        className={`grid ${size} place-items-center rounded-xl border transition-colors ${isSaved ? "border-plum bg-plum text-white" : "border-line-strong bg-card text-ink hover:border-ink"}`}>
        {isSaved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}
      </button>
      <button type="button" aria-pressed={inCompare} onClick={() => setMsg(compare.toggle(slug))}
        aria-label={inCompare ? `Remove ${title} from comparison` : `Add ${title} to comparison`} title={inCompare ? "In comparison" : "Compare"}
        className={`grid ${size} place-items-center rounded-xl border transition-colors ${inCompare ? "border-ink bg-ink text-white" : "border-line-strong bg-card text-ink hover:border-ink"}`}>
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
