"use client";
import Link from "next/link";
import { useList } from "@/lib/local-lists";
import { TECH } from "@/lib/tech";
import { TRACKS, themeName, type DiscoveryItem } from "@/lib/catalogue";
import ProjectVisual from "@/components/projects/ProjectVisual";

/** Side-by-side comparison. Only fields that exist on the records are compared. */
export default function CompareView({ items }: { items: DiscoveryItem[] }) {
  const compare = useList("compare");
  const saved = useList("saved");
  const chosen = compare.items.map((s) => items.find((p) => p.slug === s)).filter((p): p is DiscoveryItem => !!p);

  if (chosen.length < 2) {
    const savedItems = saved.items.map((s) => items.find((p) => p.slug === s)).filter((p): p is DiscoveryItem => !!p);
    return (
      <div className="rounded-2xl border border-dashed border-line-strong bg-card p-8">
        <p className="font-display text-xl font-semibold">{chosen.length === 1 ? "Add one more project to compare." : "Pick two or three projects to compare."}</p>
        <p className="mt-2 text-ink-2">Use the compare button on any project card. You can compare up to three at once.</p>
        {savedItems.length > 0 && (
          <div className="mt-6">
            <p className="t-meta mb-2 text-muted">From your saved projects</p>
            <ul className="flex flex-wrap gap-2">
              {savedItems.map((p) => (
                <li key={p.slug}><button type="button" className="chip" aria-pressed={compare.has(p.slug)} onClick={() => compare.toggle(p.slug)}>{p.title}</button></li>
              ))}
            </ul>
          </div>
        )}
        <Link href="/projects" className="btn btn-primary mt-6">Explore projects</Link>
      </div>
    );
  }

  const shared = chosen.map((p) => p.techSlugs).reduce((a, b) => a.filter((x) => b.includes(x)));
  const rows: { label: string; render: (p: DiscoveryItem) => React.ReactNode }[] = [
    { label: "Track", render: (p) => <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TRACKS[p.track].color }} />{p.category}</span> },
    { label: "Branch", render: (p) => p.branch ?? "—" },
    { label: "Build type", render: (p) => (p.hardware ? "Hardware + software" : "Software only") },
    { label: "Technologies listed", render: (p) => <ul className="flex flex-wrap gap-1">{p.technologies.map((t) => <li key={t} className="tag">{t}</li>)}</ul> },
    { label: "Stack size", render: (p) => `${p.technologies.length} technologies` },
    { label: "What you'll practise", render: (p) => <ul className="space-y-1">{TECH.filter((t) => p.techSlugs.includes(t.slug)).map((t) => <li key={t.slug}><Link className="link font-medium" href={`/technologies/${t.slug}`}>{t.name}</Link>{shared.includes(t.slug) && <span className="t-meta ml-1.5 text-muted">(shared)</span>}</li>)}</ul> },
    { label: "Project type", render: (p) => (p.kind === "topic" ? "Project idea — scope prepared with you" : "Full project with listed features and deliverables") },
    { label: "Themes", render: (p) => (p.themes.length ? p.themes.map(themeName).join(", ") : "—") },
    { label: "Features & deliverables", render: (p) => <Link href={`/projects/${p.slug}#details`} className="link">View on the project page</Link> },
    { label: "Summary", render: (p) => <span className="text-ink-2">{p.abstract ?? "Detailed information is available on enquiry."}</span> },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-2">Comparing {chosen.length} projects. {shared.length > 0 && <>They share <strong>{shared.map((s) => TECH.find((t) => t.slug === s)?.name).join(", ")}</strong>.</>}</p>
        <button type="button" className="link text-sm" onClick={compare.clear}>Clear comparison</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[44rem] border-collapse text-left text-[0.95rem]">
          <caption className="sr-only">Project comparison</caption>
          <thead>
            <tr>
              <td className="w-44 border-b border-line p-4" />
              {chosen.map((p) => (
                <th key={p.slug} scope="col" className="border-b border-l border-line p-4 align-top">
                  <div className="relative mb-3 aspect-[16/9] overflow-hidden rounded-xl"><ProjectVisual slug={p.slug} domain={p.domain} visual={p.visual} /></div>
                  <Link href={`/projects/${p.slug}`} className="font-display text-lg font-semibold leading-snug [overflow-wrap:anywhere] hover:underline">{p.title}</Link>
                  <button type="button" onClick={() => compare.remove(p.slug)} className="t-meta mt-2 block text-muted underline">Remove</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="align-top">
                <th scope="row" className="t-meta border-b border-line bg-paper/60 p-4 font-medium text-muted">{r.label}</th>
                {chosen.map((p) => <td key={p.slug} className="border-b border-l border-line p-4">{r.render(p)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-muted">Only information listed on each project record is compared. Difficulty and timelines depend on your customisation — discuss them when you enquire.</p>
    </div>
  );
}
