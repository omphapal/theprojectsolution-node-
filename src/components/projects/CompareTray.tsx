"use client";
import Link from "next/link";
import { X } from "lucide-react";
import { useList } from "@/lib/local-lists";
import { useCatalogueItems } from "@/components/access/CatalogueAccess";

/** Bottom tray that appears once a project is added to the comparison. */
export default function CompareTray({ items }: { items?: { slug: string; title: string }[] }) {
  const compare = useList("compare");
  // Names come from the unlocked catalogue (this visitor's session); a locked browser shows no tray.
  const unlocked = useCatalogueItems().items;
  const source = items ?? unlocked ?? [];
  const chosen = compare.items.map((s) => { const t = source.find((p) => p.slug === s)?.title; return t ? { slug: s, title: t } : null; })
    .filter((p): p is { slug: string; title: string } => !!p);
  if (!chosen.length) return null;
  return (
    <div role="region" aria-label="Comparison tray" className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-3xl md:bottom-6 md:pr-20">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-ink p-2.5 pl-4 text-white shadow-2xl">
        <p className="t-meta mr-1 text-white/70">Compare {chosen.length}/{compare.max}</p>
        <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {chosen.map((p) => (
            <li key={p.slug} className="inline-flex max-w-[14rem] items-center gap-1 rounded-lg bg-white/10 py-1 pl-2.5 pr-1 text-sm">
              <span className="truncate">{p.title}</span>
              <button type="button" onClick={() => compare.remove(p.slug)} aria-label={`Remove ${p.title} from comparison`} className="grid h-7 w-7 shrink-0 place-items-center rounded-md hover:bg-white/15"><X size={14} /></button>
            </li>
          ))}
        </ul>
        {chosen.length >= 2
          ? <Link href="/compare" className="btn btn-sm bg-saffron text-ink hover:bg-[#f0c75a]">Compare now</Link>
          : <span className="px-2 text-sm text-white/70">Add one more to compare</span>}
      </div>
    </div>
  );
}
