"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { StatTile, fmt } from "@/components/admin/charts";
import { TRACKS } from "@/lib/catalogue";

type Summary = { byContentStatus: { status: string; n: number }[]; byDomain: { domain: string; n: number }[]; pendingDuplicates: number; sourceReferences: number };
type Dup = { id: number; similarity: number; status: string; note?: string; aSlug: string; aTitle: string; bSlug: string; bTitle: string };
type Proj = { id: number; slug: string; title: string; domain?: string; kind: string; contentStatus: string; status: string; sources: number; interests: number };
type Report = Record<string, unknown> & { markdown: string; outcome: string; verified: boolean };

const CONTENT = ["TOPIC_ONLY", "NEEDS_DESCRIPTION", "NEEDS_TECHNICAL_REVIEW", "READY_FOR_PUBLICATION", "PUBLISHED"];
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
const unwrap = async <T,>(p: Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }>) => { const r = await p; if (!r.ok) throw new Error(r.error); return r.data; };

/** Imported catalogue: run the importer (dry run first), review near-duplicates and move topic records through content statuses. */
export default function CataloguePage() {
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ["admin", "cat-summary"], queryFn: () => unwrap(api.get<Summary>(E.adminCatalogueSummary)) });
  const dups = useQuery({ queryKey: ["admin", "cat-dups"], queryFn: () => unwrap(api.get<Dup[]>(E.adminCatalogueDuplicates + qs({ status: "PENDING" }))) });
  const [filter, setFilter] = useState({ contentStatus: "TOPIC_ONLY", domain: "", q: "" });
  const [page, setPage] = useState(1);
  const projects = useQuery({ queryKey: ["admin", "cat-projects", filter, page], queryFn: () => unwrap(api.get<{ items: Proj[]; total: number; pageSize: number }>(E.adminCatalogueProjects + qs({ ...filter, page, pageSize: 25 }))) });
  const [report, setReport] = useState<Report | null>(null);
  const [running, setRunning] = useState("");

  async function runImport(mode: "dry-run" | "apply") {
    if (mode === "apply" && !confirm("Apply the catalogue import to the database? Back up the database first. Re-running is safe: existing records are never duplicated or overwritten.")) return;
    setRunning(mode);
    const r = await api.post<Report>(`${E.adminCatalogueImport}${qs({ mode })}`, {}, { timeoutMs: 120000 });
    setRunning("");
    setReport(r.ok ? r.data : ({ markdown: `Import failed: ${r.error}`, outcome: "FAILED", verified: false } as Report));
    void qc.invalidateQueries({ queryKey: ["admin"] });
  }
  async function decide(d: Dup, status: string) {
    await api.patch(E.adminCatalogueDuplicate(d.id), { status });
    void qc.invalidateQueries({ queryKey: ["admin", "cat-dups"] });
  }
  async function setContent(p: Proj, contentStatus: string) {
    await api.patch(E.adminCatalogueContentStatus(p.id), { contentStatus });
    void qc.invalidateQueries({ queryKey: ["admin"] });
  }
  const s = summary.data;
  const pages = projects.data ? Math.max(1, Math.ceil(projects.data.total / projects.data.pageSize)) : 1;

  return (
    <section>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Catalogue &amp; import</h1>
      <p className="mt-1 text-sm text-muted">Project topics imported from the supplied PDFs and the live website. Enrich topic-only records in <Link href="/admin/projects" className="link">Projects</Link>, then move them on here.</p>
      {s && (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Source references" value={fmt(s.sourceReferences)} />
          <StatTile label="Duplicates to review" value={fmt(s.pendingDuplicates)} />
          {s.byContentStatus.slice(0, 2).map((c) => <StatTile key={c.status} label={label(c.status)} value={fmt(Number(c.n))} />)}
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="t-h3 !text-xl">Run the importer</h2>
        <p className="mt-1 text-sm text-ink-2">Always preview first. The import is transactional and idempotent: matching records are linked, never duplicated or overwritten.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={!!running} onClick={() => void runImport("dry-run")}>{running === "dry-run" ? "Previewing…" : "Preview (dry run)"}</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={!!running} onClick={() => void runImport("apply")}>{running === "apply" ? "Importing…" : "Apply import"}</button>
        </div>
        {report && <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-paper p-4 text-xs">{report.markdown}</pre>}
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="t-h3 !text-xl">Possible duplicates</h2>
        <p className="mt-1 text-sm text-ink-2">Similar titles are never merged automatically. Keep them separate, or confirm the duplicate and unpublish one record in Projects.</p>
        {dups.data?.length === 0 && <p className="mt-4 text-sm text-muted">Nothing to review.</p>}
        <ul className="mt-4 divide-y divide-line">{dups.data?.map((d) => (
          <li key={d.id} className="grid gap-3 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0 text-sm"><Link className="link [overflow-wrap:anywhere]" href={`/projects/${d.aSlug}`} target="_blank">{d.aTitle}</Link> <span className="text-muted">↔</span> <Link className="link [overflow-wrap:anywhere]" href={`/projects/${d.bSlug}`} target="_blank">{d.bTitle}</Link><span className="t-meta ml-2 text-muted">{Math.round(d.similarity * 100)}% similar</span></div>
            <div className="flex gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={() => void decide(d, "KEPT_SEPARATE")}>Keep separate</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => void decide(d, "CONFIRMED_DUPLICATE")}>Confirm duplicate</button></div>
          </li>
        ))}</ul>
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="t-h3 !text-xl">Content status</h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <select className="field" aria-label="Content status" value={filter.contentStatus} onChange={(e) => { setFilter({ ...filter, contentStatus: e.target.value }); setPage(1); }}><option value="">All statuses</option>{CONTENT.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
          <select className="field" aria-label="Domain" value={filter.domain} onChange={(e) => { setFilter({ ...filter, domain: e.target.value }); setPage(1); }}><option value="">All domains</option>{Object.values(TRACKS).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
          <input className="field" aria-label="Search titles" placeholder="Search titles" value={filter.q} onChange={(e) => { setFilter({ ...filter, q: e.target.value }); setPage(1); }} />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="rtable w-full text-left text-sm">
            <thead><tr className="border-b border-line text-muted">{["Project", "Domain", "Sources", "Enquiries", "Content status"].map((c) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}</tr></thead>
            <tbody>{projects.data?.items.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td data-label="Project" className="max-w-md px-3 py-2"><Link className="link [overflow-wrap:anywhere]" href={`/projects/${p.slug}`} target="_blank">{p.title}</Link></td>
                <td data-label="Domain" className="px-3 py-2">{p.domain ? TRACKS[p.domain]?.short ?? p.domain : "—"}</td>
                <td data-label="Sources" className="px-3 py-2 tabular-nums">{p.sources}</td>
                <td data-label="Enquiries" className="px-3 py-2 tabular-nums">{p.interests}</td>
                <td data-label="Content status" className="px-3 py-2"><select className="field !min-h-9 !py-1 text-sm" value={p.contentStatus} aria-label={`Content status for ${p.title}`} onChange={(e) => void setContent(p, e.target.value)}>{CONTENT.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {projects.data && <div className="mt-3 flex items-center justify-between text-sm"><span className="text-muted">{fmt(projects.data.total)} records · page {page} of {pages}</span><span className="flex gap-2"><button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></span></div>}
      </div>
    </section>
  );
}
