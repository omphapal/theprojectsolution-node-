"use client";
import CompareView from "@/components/projects/CompareView";
import ShortlistPage from "@/components/projects/ShortlistPage";
import CompareTray from "@/components/projects/CompareTray";
import LockedCatalogue, { type Preview } from "@/components/access/LockedCatalogue";
import { useCatalogueItems } from "@/components/access/CatalogueAccess";

/** Saved and Compare resolve their slugs against the readable catalogue, which exists only once it is unlocked. */
export default function SavedListsGate({ view, count, previews }: { view: "compare" | "shortlist"; count: number; previews: Preview[] }) {
  const { items, state, retry } = useCatalogueItems();
  if (state === "locked") return <LockedCatalogue count={count} label="projects and ideas" previews={previews} />;
  if (state === "error") return <div role="status" className="rounded-2xl border border-line bg-card p-6"><p className="font-semibold">Your saved projects couldn&rsquo;t be loaded.</p><button type="button" className="btn btn-ghost btn-sm mt-3" onClick={retry}>Try again</button></div>;
  if (state === "loading" || !items) return <div className="sheet h-64 animate-pulse" aria-busy="true" aria-label="Loading your projects" />;
  return view === "compare" ? <CompareView items={items} /> : <><ShortlistPage items={items} /><CompareTray items={items} /></>;
}
