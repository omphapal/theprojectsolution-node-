"use client";
import { useEffect } from "react";
import Link from "next/link";
import { pushRecent, useList } from "@/lib/local-lists";

/** Records a project view locally (no server tracking). */
export function TrackView({ slug }: { slug: string }) {
  useEffect(() => { pushRecent(slug); }, [slug]);
  return null;
}

/** "Recently explored" strip, shown only when the visitor has history in this browser. */
export function RecentlyExplored({ items, exclude }: { items: { slug: string; title: string; category?: string }[]; exclude?: string }) {
  const recent = useList("recent");
  const list = recent.items.filter((s) => s !== exclude).map((s) => items.find((p) => p.slug === s)).filter((p): p is { slug: string; title: string; category?: string } => !!p).slice(0, 4);
  if (!list.length) return null;
  return (
    <section aria-labelledby="recent-heading" className="container-x pb-16">
      <h2 id="recent-heading" className="t-meta mb-3 text-muted">Recently explored in this browser</h2>
      <ul className="flex flex-wrap gap-2">
        {list.map((p) => <li key={p.slug}><Link href={`/projects/${p.slug}`} className="chip">{p.title}</Link></li>)}
      </ul>
    </section>
  );
}
