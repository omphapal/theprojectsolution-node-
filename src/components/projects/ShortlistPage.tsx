"use client";
import Link from "next/link";
import ProjectCard from "@/components/projects/ProjectCard";
import { useList } from "@/lib/local-lists";
import type { DiscoveryItem } from "@/lib/catalogue";

/** Saved projects, resolved against the catalogue (no per-item API requests). */
export default function ShortlistPage({ items }: { items: DiscoveryItem[] }) {
  const saved = useList("saved");
  const compare = useList("compare");
  const found = saved.items.map((s) => items.find((p) => p.slug === s)).filter((p): p is DiscoveryItem => !!p);
  const missing = saved.items.filter((s) => !items.some((p) => p.slug === s));

  if (!saved.items.length) {
    return (
      <div className="rounded-2xl border border-dashed border-line-strong bg-card p-8">
        <p className="font-display text-xl font-semibold">Nothing saved yet.</p>
        <p className="mt-2 text-ink-2">Use the bookmark button on any project to keep it here while you decide.</p>
        <Link href="/projects" className="btn btn-primary mt-5">Explore projects</Link>
      </div>
    );
  }
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-2">{found.length} saved project{found.length === 1 ? "" : "s"} · stored in this browser only.</p>
        <div className="flex gap-2">
          {compare.items.length >= 2 && <Link href="/compare" className="btn btn-ink btn-sm">Compare {compare.items.length} selected</Link>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Remove all saved projects?")) saved.clear(); }}>Clear all</button>
        </div>
      </div>
      {missing.length > 0 && (
        <p role="status" className="mb-5 rounded-xl border border-line bg-card p-4 text-sm">
          {missing.length} saved project{missing.length === 1 ? " is" : "s are"} no longer in the catalogue.{" "}
          <button type="button" className="link" onClick={() => missing.forEach((m) => saved.remove(m))}>Remove {missing.length === 1 ? "it" : "them"}</button>
        </p>
      )}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{found.map((p) => <li key={p.slug}><ProjectCard p={p} /></li>)}</ul>
      <p className="mt-6 text-sm text-muted">Tip: use the compare button on two or three saved projects to see them side by side.</p>
    </>
  );
}
